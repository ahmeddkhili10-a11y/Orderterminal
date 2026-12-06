import { describe, expect, it } from 'vitest';
import { TapeBars } from './tapeBars.mjs';

const MIN = 60_000;
const T = Date.UTC(2026, 11, 6, 9, 0);

describe('candles built from the live trade stream', () => {
  it('buckets trades into 1-minute candles and builds 5-minute candles from them', () => {
    const tb = new TapeBars();
    tb.opened(T - 1);
    const trades = [
      [T + 5_000, 100, 1],
      [T + 20_000, 103, 2],
      [T + 50_000, 99, 1],
      [T + MIN + 1_000, 101, 1],
      [T + 4 * MIN + 30_000, 104, 3],
      [T + 5 * MIN + 1, 105, 1],
    ];
    for (const [t, p, q] of trades) tb.onTrade(t, p, q);
    const m1 = tb.closedSince(MIN, T - MIN, T + 5 * MIN + 2);
    expect(m1.map((b) => [b.time - T, b.open, b.high, b.low, b.close, b.volume])).toEqual([
      [0, 100, 103, 99, 99, 4],
      [MIN, 101, 101, 101, 101, 1],
      [4 * MIN, 104, 104, 104, 104, 3],
    ]);
    const m5 = tb.closedSince(5 * MIN, T - 5 * MIN, T + 5 * MIN + 2);
    expect(m5).toEqual([{ time: T, open: 100, high: 104, low: 99, close: 104, volume: 8 }]);
    // the candle still open is not passed on
    expect(tb.closedSince(5 * MIN, T, T + 9 * MIN)).toEqual([]);
  });

  it('never passes on a candle the stream did not fully cover: it was not open yet, or it broke', () => {
    const tb = new TapeBars();
    tb.opened(T + 30_000);
    tb.onTrade(T + 40_000, 100, 1);
    tb.onTrade(T + 70_000, 101, 1);
    // the minute from T began before the stream opened
    expect(tb.closedSince(MIN, T - MIN, T + 2 * MIN)).toBeNull();
    expect(tb.closedSince(MIN, T, T + 2 * MIN).map((b) => b.time - T)).toEqual([MIN]);
    tb.broke();
    expect(tb.closedSince(MIN, T, T + 2 * MIN)).toBeNull();
  });

  it('keeps six hours of minutes, and refuses candle sizes that are not whole minutes', () => {
    const tb = new TapeBars();
    tb.opened(T - 1);
    tb.onTrade(T, 1, 1);
    tb.onTrade(T + 7 * 3_600_000, 2, 1);
    expect(tb.m.has(T)).toBe(false);
    expect(tb.closedSince(30_000, T, T + MIN)).toBeNull();
  });
});
