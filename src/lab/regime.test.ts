import { describe, expect, it } from 'vitest';
import { regimeAt, regimeBook, regimeList, regimeNow, REGIME_WARMUP, withRegimes } from './regime';

/** candles: a steady trend, then a wild chop */
function bars(): { high: number; low: number; close: number }[] {
  const out: { high: number; low: number; close: number }[] = [];
  let p = 100;
  for (let i = 0; i < 300; i++) {
    p *= 1.001;
    out.push({ high: p * 1.0005, low: p * 0.9995, close: p });
  }
  for (let i = 0; i < 300; i++) {
    p *= i % 2 ? 1.02 : 1 / 1.02;
    out.push({ high: p * 1.01, low: p * 0.99, close: p });
  }
  return out;
}

describe('the market regime', () => {
  const b = bars();
  it('a steady climb is calm and trending; a violent chop is volatile and ranging — until the chop is the usual, then it is calm', () => {
    expect(regimeAt(b, 290)).toBe('calm-trend');
    expect(regimeAt(b, 340)).toBe('wild-range');
    // volatility is judged against the last 200 candles: a chop that has lasted far longer is the market's usual state
    expect(regimeAt(b, 580)).toBe('calm-range');
    expect(regimeAt(b, REGIME_WARMUP - 1)).toBeNull();
    expect(regimeNow(b.slice(0, 290))).toBe('calm-trend');
  });

  it('never looks ahead: cutting the future off does not change it', () => {
    for (const i of [250, 300, 320, 450, 599]) expect(regimeAt(b.slice(0, i), i)).toBe(regimeAt(b, i));
  });

  it('a strategy sits out the regimes it clearly lost in, and keeps those it earned in or could not be judged in', () => {
    const t = (entryI: number, ret: number) => ({ entryI, ret });
    // wins when calm and trending, loses early in the wild chop
    const trades = [...Array.from({ length: 10 }, (_, i) => t(230 + i * 5, 0.004)), ...Array.from({ length: 10 }, (_, i) => t(318 + i * 8, -0.003))];
    const book = regimeBook([{ m: { bars: b }, bt: { trades } }]);
    expect(book.stats['calm-trend']).toMatchObject({ n: 10, wins: 10 });
    expect(book.stats['calm-trend']!.ret).toBeCloseTo(0.04, 9);
    expect(book.blocked).toEqual(['wild-range']);
    // lost everywhere it could be judged: not a regime problem, nothing blocked
    expect(regimeBook([{ m: { bars: b }, bt: { trades: trades.map((x) => ({ ...x, ret: -Math.abs(x.ret) })) } }]).blocked).toEqual([]);
  });

  it('deployed rules carry the regimes to sit out (none: it trades in every one), in words for the screen and the phone', () => {
    const spec = { name: 'x' };
    expect(withRegimes(spec, { blocked: ['wild-range'] })).toEqual({ name: 'x', regimeBlock: ['wild-range'] });
    expect(withRegimes(spec, { blocked: [] })).toBe(spec);
    expect(withRegimes(spec, undefined)).toBe(spec);
    expect(withRegimes(spec, { blocked: ['nonsense' as never] })).toBe(spec);
    expect(regimeList(['calm-range', 'wild-trend'])).toBe('calm and ranging, volatile and trending');
    expect(regimeList(undefined)).toBe('');
  });
});
