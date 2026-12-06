import { describe, expect, it } from 'vitest';
import { armyReplay, leanCap, tapeOf, tradesOf, type TapeTrade } from './armyTape';

const MIN = 60_000;
const T = Date.UTC(2026, 10, 2);
const tr = (m: number, hold: number, coin: string, side: 1 | -1, ret: number): TapeTrade => ({ t0: T + m * MIN, t1: T + (m + hold) * MIN, coin, side, ret });

describe('the army tested trade by trade', () => {
  it('keeps a run’s trades compact — entry, minutes held (to the end of the exit candle), coin, side, return — and reads them back', () => {
    const bars = Array.from({ length: 10 }, (_, i) => ({ time: T + i * 5 * MIN }));
    const tp = tapeOf(
      [
        { m: { coin: 'BTC', bars }, bt: { trades: [{ side: 1, entryI: 1, exitI: 3, ret: 0.0012345 }] } },
        { m: { coin: 'ETH', bars }, bt: { trades: [{ side: -1, entryI: 0, exitI: 0, ret: -0.002 }] } },
      ],
      5 * MIN,
    )!;
    expect(tp.coins).toEqual(['ETH', 'BTC']);
    expect(tradesOf(tp)).toEqual([
      { t0: T, t1: T + 5 * MIN, coin: 'ETH', side: -1, ret: -0.002 },
      { t0: T + 5 * MIN, t1: T + 20 * MIN, coin: 'BTC', side: 1, ret: 0.001235 },
    ]);
    // the fresh-data tape follows; a trade in both is kept once
    expect(tradesOf(tp, tp)).toHaveLength(2);
    expect(tapeOf([], MIN)).toBeUndefined();
  });

  it('replays under the swarm’s rules: own coins only, one position a coin, the slots, and at most half the slots on one side', () => {
    const a = { id: 'a', weight: 0.5, coins: ['BTC', 'ETH'], trades: [tr(0, 30, 'BTC', 1, 0.01), tr(5, 10, 'ETH', 1, 0.004), tr(100, 10, 'SOL', 1, 0.05)] };
    // b wants BTC while a holds it (lost: the coin), then a long on SOL while a holds two longs (lost: the lean), then a short on DOGE (taken)
    const b = { id: 'b', weight: 0.5, coins: ['BTC', 'SOL', 'DOGE'], trades: [tr(10, 10, 'BTC', 1, 0.02), tr(12, 10, 'SOL', 1, 0.01), tr(14, 10, 'DOGE', -1, 0.006)] };
    const r = armyReplay([a, b], { slots: 4, lean: 2 })!;
    expect(r.taken).toBe(3);
    expect(r.lost).toEqual({ coin: 1, slots: 0, lean: 1 });
    expect(r.peak).toBe(3);
    expect(r.winRate).toBe(1);
    // a's SOL trade is not on its own coins: never counted
    const two = armyReplay([a, b], { slots: 2, lean: 2 })!;
    expect(two.lost.slots).toBeGreaterThan(0);
    expect(leanCap(8)).toBe(4);
    expect(leanCap(2)).toBe(2);
  });

  it('a steady army reads as steady hour by hour; an empty one is nothing', () => {
    const trades = Array.from({ length: 24 * 30 }, (_, i) => tr(i * 60, 20, 'BTC', 1, i % 3 ? 0.002 : -0.001));
    const r = armyReplay([{ id: 'a', weight: 1, coins: ['BTC'], trades }])!;
    expect(r.days).toBeCloseTo(30, 0);
    expect(r.perDay).toBeCloseTo(24, 0);
    expect(r.sharpe).toBeGreaterThan(10);
    expect(r.maxDD).toBeLessThan(0.01);
    expect(armyReplay([{ id: 'a', weight: 1, coins: ['ETH'], trades }])).toBeNull();
  });
});
