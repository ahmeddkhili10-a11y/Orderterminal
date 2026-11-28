// /journal on Telegram: the numbers, the picture's page, the caption and the buttons.
import { describe, expect, it } from 'vitest';
import { jnData, jnState, journalStats, journalView, money, PAGE, pick } from './journalCard.mjs';

const NOW = new Date(2026, 10, 28, 18, 0).getTime();
const H = 3_600_000;
let n = 0;
const row = (o) => ({ id: `r${n++}`, source: 'swarm', who: 'Trend', mode: 'live', coin: 'BTC', quote: 'USDC', side: 'buy', qty: 0.001, entry: 50_000, exit: 50_500, fees: 0.05, pnl: 1, r: 1, closed: NOW - H, opened: NOW - 2 * H, ...o });

describe('the journal’s numbers', () => {
  const rows = [
    row({ pnl: 3, r: 1.5, closed: NOW - 50 * H, coin: 'ETH', qty: 0.01, entry: 3000 }),
    row({ pnl: -1, r: -1, closed: NOW - 40 * H, coin: 'SOL', qty: 0.2, entry: 180 }),
    row({ pnl: -2, r: -1, closed: NOW - 30 * H }),
    row({ pnl: 4, r: 2, closed: NOW - 20 * H, who: 'Lab · VWAP band snap-back', source: 'lab' }),
    row({ pnl: 1, r: 0.5, closed: NOW - 2 * H }),
    row({ pnl: 50, r: null, quote: 'ZAR', coin: 'BTC', closed: NOW - 3 * H, who: 'Luno lane', source: 'lane' }),
  ];
  const st = journalStats(rows);

  it('counts dollars and rands apart, and wins, losses, the win rate and the profit factor', () => {
    expect(st.trades).toBe(5);
    expect(st.wins).toBe(3);
    expect(st.losses).toBe(2);
    expect(st.winRate).toBeCloseTo(0.6, 9);
    expect(st.net).toBeCloseTo(5, 9);
    expect(st.profitFactor).toBeCloseTo(8 / 3, 9);
    expect(st.avgWin).toBeCloseTo(8 / 3, 9);
    expect(st.avgLoss).toBeCloseTo(1.5, 9);
    expect(st.totalR).toBeCloseTo(2, 9);
    expect(st.zar).toEqual({ trades: 1, net: 50, wins: 1 });
  });

  it('the best and worst trade, the deepest drop, the current streak and the position sizes', () => {
    expect(st.best.pnl).toBe(4);
    expect(st.worst.pnl).toBe(-2);
    // the running total 3 → 2 → 0 → 4 → 5: the deepest drop from a high is 3
    expect(st.maxDD).toBeCloseTo(3, 9);
    expect(st.streak).toBe(2);
    expect(st.maxSize).toBeCloseTo(50, 9);
    expect(st.avgSize).toBeCloseTo((30 + 36 + 50 + 50 + 50) / 5, 9);
    expect(st.curve.map((c) => c.v)).toEqual([3, 2, 0, 4, 5]);
    expect(st.byWho[0].who).toBe('Lab · VWAP band snap-back');
  });

  it('a period and a mode choose the trades: today from midnight, the last 7 days, live, paper or both', () => {
    const r = [row({ closed: NOW - 2 * H }), row({ closed: NOW - 20 * H }), row({ closed: NOW - 9 * 24 * H }), row({ closed: NOW - 3 * H, mode: 'paper' })];
    expect(pick(r, { period: 'today', mode: 'live' }, NOW)).toHaveLength(1);
    expect(pick(r, { period: '7d', mode: 'live' }, NOW)).toHaveLength(2);
    expect(pick(r, { period: 'all', mode: 'live' }, NOW)).toHaveLength(3);
    expect(pick(r, { period: 'all', mode: 'paper' }, NOW)).toHaveLength(1);
    expect(pick(r, { period: 'all', mode: 'both' }, NOW)).toHaveLength(4);
  });

  it('money as people read it', () => {
    expect(money(1234.5)).toBe('+$1,234.50');
    expect(money(-8.4)).toBe('−$8.40');
    expect(money(12.3, true)).toBe('+R12.30');
    expect(money(33.7, false, false)).toBe('$33.70');
  });
});

describe('the card and its buttons', () => {
  const many = Array.from({ length: 15 }, (_, i) => row({ pnl: i % 3 === 0 ? -1 : 2, closed: NOW - (i + 1) * H, coin: i === 0 ? '<b>X</b>' : 'BTC' }));

  it('a page of trades, newest first, each with its size, and profits green and losses red', () => {
    const v = journalView(many, { period: '7d', mode: 'live', page: 0 }, NOW);
    expect(v.pages).toBe(Math.ceil(15 / PAGE));
    expect((v.image.match(/class="tr"/g) ?? []).length).toBe(PAGE);
    expect(v.image).toContain('#3ddc97');
    expect(v.image).toContain('#ff5c6c');
    expect(v.image).toContain('NET P&amp;L');
    // a coin name is shown as text, never as markup
    expect(v.image).toContain('&lt;b&gt;X&lt;/b&gt;');
    expect(v.image).not.toContain('<b>X</b>');
    expect(v.caption).toMatch(/^📒 <b>Trading journal<\/b> · Live · Last 7 days\n🟢 Net <b>\+\$15\.00<\/b>/);
    expect(v.caption).toMatch(/win rate <b>67%<\/b>/);
    expect(v.caption).toContain(`Trades 1–${PAGE} of 15, newest first`);
  });

  it('buttons: the period, paper or live, and the pages; the current one marked; every button under 64 bytes', () => {
    const v = journalView(many, { period: '7d', mode: 'live', page: 1 }, NOW);
    const flat = v.keyboard.flat();
    expect(flat.every((b) => Buffer.byteLength(b.callback_data) <= 64)).toBe(true);
    expect(flat.find((b) => b.text === '• 7 days •').callback_data).toBe('jn:7d:live:0');
    expect(flat.find((b) => b.text === '📝 Paper').callback_data).toBe('jn:7d:paper:0');
    expect(flat.find((b) => b.text === '◀ Newer').callback_data).toBe('jn:7d:live:0');
    expect(flat.find((b) => b.text === 'Older ▶').callback_data).toBe('jn:7d:live:2');
    expect(flat.find((b) => b.text.startsWith('↻')).text).toBe(`↻ 2/${v.pages}`);
    // the last page has no "older"; a page past the end shows the last one
    const last = journalView(many, { period: '7d', mode: 'live', page: 99 }, NOW);
    expect(last.page).toBe(last.pages - 1);
    expect(last.keyboard.flat().some((b) => b.text === 'Older ▶')).toBe(false);
  });

  it('nothing in the period: says so, and the buttons still work', () => {
    const v = journalView(many, { period: 'today', mode: 'paper', page: 0 }, NOW);
    expect(v.caption).toContain('No finished trades in this period yet.');
    expect(v.image).toContain('No finished trades here yet');
    expect(v.keyboard.flat().length).toBeGreaterThan(5);
  });

  it('the buttons’ state is read back, with sensible defaults for anything unknown', () => {
    expect(jnState('jn:all:both:3')).toEqual({ period: 'all', mode: 'both', page: 3 });
    expect(jnState('jn:nope:who:-4', 'paper')).toEqual({ period: '30d', mode: 'paper', page: 0 });
    expect(jnData({ period: 'today', mode: 'live', page: 2 })).toBe('jn:today:live:2');
  });
});
