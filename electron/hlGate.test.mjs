import { afterEach, describe, expect, it, vi } from 'vitest';
import { candleCount, guardHyperliquid, HlGate, infoWeight, statsFromSnapshot } from './hlGate.mjs';

/** a gate on a clock that only moves when someone waits */
function virtual(o = {}) {
  let t = 1_000_000;
  const gate = new HlGate({ ...o, now: () => t, sleep: async (ms) => void (t += ms) });
  return { gate, now: () => t };
}

describe('Hyperliquid weights (its documentation)', () => {
  it('prices and the account are light, almost everything else weighs 20, long candle requests more', () => {
    expect(infoWeight({ type: 'clearinghouseState', user: '0x1' })).toBe(2);
    expect(infoWeight({ type: 'allMids' })).toBe(2);
    expect(infoWeight({ type: 'metaAndAssetCtxs' })).toBe(20);
    expect(infoWeight({ type: 'userRole' })).toBe(60);
    const end = 1_700_000_000_000;
    expect(candleCount({ req: { interval: '1h', startTime: end - 100 * 3_600_000, endTime: end } })).toBe(101);
    expect(infoWeight({ type: 'candleSnapshot', req: { interval: '1m', startTime: end - 5000 * 60_000, endTime: end } })).toBe(20 + Math.ceil(5000 / 60));
  });
});

describe('one budget for the whole app', () => {
  it('never spends more than its allowance in a minute, however many places ask at once', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      const gate = new HlGate({ perMin: 900, burst: 240 });
      const spent = [];
      const send = (i) => gate.request({ url: 'https://api.hyperliquid.xyz/info', body: JSON.stringify({ type: 'userFills', user: `0x${i}` }) }, async () => (spent.push({ t: Date.now(), w: 20 }), []));
      const t0 = Date.now();
      let done = false;
      const all = Promise.all(Array.from({ length: 200 }, (_, i) => send(i))).then(() => (done = true));
      while (!done) await vi.advanceTimersByTimeAsync(100);
      await all;
      // in any 60 s window: at most the allowance plus the burst
      for (const a of spent) {
        const w = spent.filter((b) => b.t >= a.t && b.t < a.t + 60_000).reduce((s, b) => s + b.w, 0);
        expect(w).toBeLessThanOrEqual(900 + 240);
      }
      // and it keeps going at the allowed pace: 200 × 20 = 4,000 weight ≈ 4–5 minutes
      expect(Date.now() - t0).toBeGreaterThan(3 * 60_000);
      expect(Date.now() - t0).toBeLessThan(5 * 60_000);
    } finally {
      vi.useRealTimers();
    }
  });

  it('trading goes first: long history downloads wait while an order or the account needs the budget', async () => {
    const { gate } = virtual({ perMin: 600, burst: 100, reserve: 40 });
    const order = [];
    const big = (i) => gate.request({ url: 'https://api.hyperliquid.xyz/info', body: JSON.stringify({ type: 'candleSnapshot', req: { coin: 'BTC', interval: '1m', startTime: 0, endTime: 5000 * 60_000 }, n: i }) }, async () => (order.push(`history${i}`), []));
    const trade = () => gate.request({ url: 'https://api.hyperliquid.xyz/exchange', body: '{}' }, async () => (order.push('order'), {}));
    const p = [big(1), big(2), big(3)];
    p.push(trade());
    await Promise.all(p);
    expect(order.indexOf('order')).toBeLessThan(order.indexOf('history2'));
  });

  it('the market snapshot is asked once and shared by every feed for a few seconds', async () => {
    const { gate } = virtual();
    let asked = 0;
    const snap = () => gate.request({ url: 'https://api.hyperliquid.xyz/info', body: '{"type":"metaAndAssetCtxs"}' }, async () => (asked++, [{ universe: [{ name: 'BTC' }] }, [{ markPx: '1' }]]));
    const all = await Promise.all([snap(), snap(), snap(), snap()]);
    expect(asked).toBe(1);
    expect(all[0]).toEqual(all[3]);
    all[0][0].universe.push('changed by a caller');
    expect((await snap())[0].universe).toHaveLength(1);
    expect(asked).toBe(1);
  });

  it('your own account is never shared between callers over time (always fresh), only while one request is on its way', async () => {
    const { gate } = virtual();
    let asked = 0;
    const acct = () => gate.request({ url: 'https://api.hyperliquid.xyz/info', body: '{"type":"clearinghouseState","user":"0x1"}', privateConn: true }, async () => (asked++, { v: asked }));
    await Promise.all([acct(), acct()]);
    expect(asked).toBe(1);
    await acct();
    expect(asked).toBe(2);
  });

  it('a 429 puts the whole app in debt: the next requests wait about half a minute', async () => {
    const { gate, now } = virtual({ perMin: 900, burst: 240 });
    await expect(gate.request({ url: 'https://api.hyperliquid.xyz/info', body: '{"type":"x1"}' }, async () => Promise.reject(new Error('hyperliquid POST https://api.hyperliquid.xyz/info 429 Too Many Requests null')))).rejects.toThrow(/429/);
    expect(gate.stats.limited).toBe(1);
    const t0 = now();
    await gate.request({ url: 'https://api.hyperliquid.xyz/info', body: '{"type":"x2"}' }, async () => ({}));
    expect(now() - t0).toBeGreaterThan(25_000);
  });
});

describe('every Hyperliquid connection goes through it', () => {
  it('a Hyperliquid connection is guarded; any other exchange is left alone', async () => {
    const { gate } = virtual();
    const calls = [];
    const hl = { id: 'hyperliquid', fetch: async (url, method, headers, body) => (calls.push(body), { ok: 1 }) };
    guardHyperliquid(hl, gate);
    guardHyperliquid(hl, gate);
    await hl.fetch('https://api.hyperliquid.xyz/info', 'POST', {}, '{"type":"allMids"}');
    expect(calls).toEqual(['{"type":"allMids"}']);
    expect(gate.stats.requests).toBe(1);
    const bn = { id: 'binance', fetch: async () => 'raw' };
    const f = bn.fetch;
    guardHyperliquid(bn, gate);
    expect(bn.fetch).toBe(f);
  });

  it("a coin's numbers come from the shared snapshot", () => {
    const snap = [{ universe: [{ name: 'ETH' }, { name: 'BTC' }] }, [{ markPx: '3000' }, { markPx: '100000', midPx: '100001', prevDayPx: '98000', oraclePx: '99990', funding: '0.0000125', openInterest: '2', dayNtlVlm: '5e9' }]];
    expect(statsFromSnapshot(snap, 'BTC')).toEqual({ last: 100001, markPrice: 100000, indexPrice: 99990, change24hPct: ((100000 - 98000) / 98000) * 100, volume24hUsd: 5e9, fundingRate: 0.0000125, openInterest: 2, openInterestUsd: 200000 });
    expect(statsFromSnapshot(snap, 'DOGE')).toBeNull();
  });
});
