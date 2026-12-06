// The order-flow recorder: the edge finder's coins get their 10-second candles whether or not the
// swarm runs — a light trades-only feed for each coin the swarm is not streaming, handed back and
// forth as the swarm starts and stops.
import { describe, expect, it } from 'vitest';
import { FlowRecorder } from './flowRecorder.mjs';
import { FLOW_MS } from './flowBars.mjs';

function fakeCcxt() {
  const subs = new Map();
  return {
    subs,
    opts: new Map(),
    subscribe(sid, ex, symbol, emit, opts) {
      subs.set(sid, { ex, symbol, emit });
      this.opts.set(sid, opts);
    },
    unsubscribe(sid) {
      subs.delete(sid);
    },
  };
}

describe('the order-flow recorder', () => {
  it('records the coins the swarm is not streaming, trades only, and saves each closed 10-second candle', () => {
    const T0 = Date.UTC(2026, 11, 6, 9);
    let now = T0 - 1;
    const ccxt = fakeCcxt();
    const saved = [];
    let coins = ['BTC', 'ETH', 'SOL'];
    let covered = ['ETH'];
    const r = new FlowRecorder({ ccxt, save: (coin, bars) => saved.push({ coin, bars }), coins: () => coins, covered: () => covered, now: () => now });
    r.sync();
    expect(r.recording.sort()).toEqual(['BTC', 'SOL']);
    expect(ccxt.subs.get('flowrec-BTC')).toMatchObject({ ex: 'hyperliquid', symbol: 'BTC/USDC:USDC' });
    expect(ccxt.opts.get('flowrec-BTC')).toEqual({ tradesOnly: true });
    // BTC's feed opens, trades arrive: a closed candle is saved on the next look
    const btc = ccxt.subs.get('flowrec-BTC').emit;
    btc({ kind: 'status', state: 'open' });
    btc({ kind: 'trades', trades: [{ t: T0 + 100, p: 100, q: 2, s: 'buy' }, { t: T0 + 200, p: 101, q: 3, s: 'sell' }] });
    now = T0 + FLOW_MS + 1;
    r.sync();
    expect(saved).toEqual([{ coin: 'BTC', bars: [{ time: T0, open: 100, high: 101, low: 100, close: 101, volume: 5, buyVol: 2 }] }]);
    // the swarm starts streaming BTC: the recorder lets it go; the swarm stops ETH: the recorder takes it
    covered = ['BTC'];
    r.sync();
    expect(r.recording.sort()).toEqual(['ETH', 'SOL']);
    expect(ccxt.subs.has('flowrec-BTC')).toBe(false);
    // a dropped feed: nothing it said afterwards counts
    btc({ kind: 'trades', trades: [{ t: now, p: 1, q: 1, s: 'buy' }] });
    // no longer breeding at the 10-second pace: everything stops
    coins = [];
    r.sync();
    expect(r.recording).toEqual([]);
    expect(ccxt.subs.size).toBe(0);
    expect(saved).toHaveLength(1);
  });

  it('a feed that breaks leaves a gap, never a guess', () => {
    const T0 = Date.UTC(2026, 11, 6, 9);
    let now = T0 - 1;
    const ccxt = fakeCcxt();
    const saved = [];
    const r = new FlowRecorder({ ccxt, save: (coin, bars) => saved.push(...bars), coins: () => ['BTC'], now: () => now });
    r.sync();
    const emit = ccxt.subs.get('flowrec-BTC').emit;
    emit({ kind: 'status', state: 'open' });
    emit({ kind: 'trades', trades: [{ t: T0 + 100, p: 100, q: 1, s: 'buy' }] });
    emit({ kind: 'status', state: 'error', error: 'gone' });
    now = T0 + 5 * FLOW_MS;
    r.sync();
    expect(saved).toEqual([]);
    expect(r.state()).toEqual([{ coin: 'BTC', feed: 'error', error: 'gone' }]);
  });
});
