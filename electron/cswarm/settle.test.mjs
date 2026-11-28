import { describe, expect, it } from 'vitest';
import { entryFills, exitFills, settleEntry, settleTrade } from './settle.mjs';

const fill = (o) => ({ id: o.id ?? Math.random().toString(36), order: o.order ?? null, time: o.time, side: o.side, price: o.price, amount: o.amount, fee: o.fee === undefined ? { cost: 0.01, currency: 'USDC' } : o.fee, closedPnl: o.closedPnl ?? null });
const pos = { side: 'buy', qty: 1, amount: 1, openedAt: 10_000, entryOrderIds: ['e1'], exitOrderIds: ['x1'], stopOrderId: 's1' };

describe('a live trade settled from the exchange’s own fills', () => {
  it('the entry and exit are found by their order ids, and the money is the exchange’s', () => {
    const fills = [
      fill({ order: 'e1', time: 10_000, side: 'buy', price: 100, amount: 0.4, fee: { cost: 0.02, currency: 'USDC' } }),
      fill({ order: 'e1', time: 10_001, side: 'buy', price: 101, amount: 0.6, fee: { cost: 0.03, currency: 'USDC' } }),
      fill({ order: 'zz', time: 10_500, side: 'buy', price: 50, amount: 9 }), // another order: ignored
      fill({ order: 'x1', time: 20_000, side: 'sell', price: 110, amount: 1, fee: { cost: 0.05, currency: 'USDC' }, closedPnl: 9.4 }),
    ];
    expect(entryFills(pos, fills)).toHaveLength(2);
    expect(exitFills(pos, fills)).toHaveLength(1);
    const s = settleTrade(pos, fills);
    expect(s.entry).toBeCloseTo(100.6, 6);
    expect(s.exit).toBe(110);
    expect(s.gross).toBeCloseTo(9.4, 6);
    expect(s.fees).toBeCloseTo(0.1, 6);
    expect(s.pnl).toBeCloseTo(9.3, 6);
    expect(s.feesReal).toBe(true);
    expect(s.exchangePnl).toBe(9.4);
    expect(s.closedAt).toBe(20_000);
    expect(settleEntry(pos, fills)).toMatchObject({ entry: expect.closeTo(100.6, 6), fees: expect.closeTo(0.05, 6), amount: 1 });
  });

  it('a short: the exchange stop’s fill is its exit', () => {
    const p = { ...pos, side: 'sell', exitOrderIds: [] };
    const fills = [fill({ order: 'e1', time: 10_000, side: 'sell', price: 100, amount: 1 }), fill({ order: 's1', time: 30_000, side: 'buy', price: 104, amount: 1 })];
    const s = settleTrade(p, fills);
    expect(s.exit).toBe(104);
    expect(s.gross).toBeCloseTo(-4, 6);
  });

  it('without order ids (older positions), by side and time', () => {
    const p = { side: 'buy', qty: 2, amount: 2, openedAt: 10_000 };
    const fills = [
      fill({ time: 5_000, side: 'sell', price: 90, amount: 2 }), // before it opened
      fill({ time: 10_400, side: 'buy', price: 100, amount: 2 }),
      fill({ time: 40_000, side: 'sell', price: 95, amount: 2 }),
    ];
    expect(settleTrade(p, fills).gross).toBeCloseTo(-10, 6);
  });

  it('nothing is settled when the fills do not account for the whole size, and a fee in another coin is not counted as real', () => {
    const short = [fill({ order: 'e1', time: 10_000, side: 'buy', price: 100, amount: 1 }), fill({ order: 'x1', time: 20_000, side: 'sell', price: 110, amount: 0.5 })];
    expect(settleTrade(pos, short)).toBeNull();
    expect(settleTrade(pos, [])).toBeNull();
    expect(settleEntry(pos, [])).toBeNull();
    const odd = [fill({ order: 'e1', time: 10_000, side: 'buy', price: 100, amount: 1, fee: { cost: 1, currency: 'HYPE' } }), fill({ order: 'x1', time: 20_000, side: 'sell', price: 110, amount: 1 })];
    expect(settleTrade(pos, odd).feesReal).toBe(false);
  });
});
