import { describe, expect, it } from 'vitest';
import { newBook, riskGate, RISK_DEFAULTS, shiftBook, updateBook } from './risk.mjs';
import { perpFlows } from './flows.mjs';

const ME = '0xAbC';
const T = Date.UTC(2026, 11, 5, 12);

describe("Hyperliquid's record of money moved", () => {
  it('deposits in, withdrawals out (fee too), transfers by direction; trading is left out', () => {
    const rows = [
      { time: T + 1, hash: '0x1', delta: { type: 'deposit', usdc: '100.0' } },
      { time: T + 2, hash: '0x2', delta: { type: 'withdraw', usdc: '30.0', fee: '1.0', nonce: 1 } },
      { time: T + 3, hash: '0x3', delta: { type: 'accountClassTransfer', usdc: '5', toPerp: false } },
      { time: T + 4, hash: '0x4', delta: { type: 'accountClassTransfer', usdc: '2', toPerp: true } },
      { time: T + 5, hash: '0x5', delta: { type: 'internalTransfer', usdc: '7', user: '0xother', destination: '0xabc', fee: '0' } },
      { time: T + 6, hash: '0x6', delta: { type: 'internalTransfer', usdc: '4', user: '0xABC', destination: '0xother', fee: '1' } },
      { time: T + 7, hash: '0x7', delta: { type: 'liquidation', accountValue: '10' } },
      { time: T + 8, hash: '0x8', delta: { type: 'spotTransfer', token: 'HYPE', amount: '3' } },
    ];
    expect(perpFlows(rows, ME).map((f) => [f.kind, f.usd])).toEqual([
      ['deposit', 100],
      ['withdrawal', -31],
      ['transfer out to spot', -5],
      ['transfer in from spot', 2],
      ['transfer in', 7],
      ['transfer out', -5],
    ]);
    const ids = perpFlows(rows, ME).map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('the risk record moves with the money, never counting it twice', () => {
  it('a withdrawal during the day: the day, the high and the floor move — no loss today', () => {
    let b = newBook(100, T - 3 * 3_600_000);
    b = updateBook(b, 100, RISK_DEFAULTS, T - 2 * 3_600_000);
    const after = shiftBook(b, -30, T - 3_600_000);
    expect(after).toMatchObject({ start: 70, peak: 70, dayStart: 70 });
    expect(riskGate(after, 70, 0, RISK_DEFAULTS, T)).toBeNull();
    // read as a loss, it would have stopped the swarm for the day
    expect(riskGate(b, 70, 0, RISK_DEFAULTS, T)).toMatch(/down 30.0% today|under its floor/);
  });

  it('a withdrawal before the day began: today already starts without it, so the day does not move', () => {
    const b = { ...newBook(100, T - 48 * 3_600_000), dayStart: 70, dayAt: T - 3_600_000 };
    const after = shiftBook(b, -30, T - 5 * 3_600_000);
    expect(after.dayStart).toBe(70);
    expect(after.start).toBe(70);
  });
});

describe('an army of positions at once never raises the account’s risk', () => {
  it('with more slots, each trade risks less: all of them together risk what two trades did', async () => {
    const { sizeTrade } = await import('./risk.mjs');
    const book = newBook(1000, T);
    const base = { price: 100, stop: 99, side: 'buy', equity: 1000, book };
    const two = sizeTrade(base, { ...RISK_DEFAULTS, maxOpen: 2 });
    const eight = sizeTrade(base, { ...RISK_DEFAULTS, maxOpen: 8 });
    // $10 at risk a trade with two slots (1 %); a quarter of that with eight — $20 at most either way
    expect(two.riskUsd).toBeCloseTo(10, 6);
    expect(eight.riskUsd).toBeCloseTo(2.5, 6);
    expect(eight.why).toMatch(/8 at once: 25% of the usual risk each/);
    expect(8 * eight.riskUsd).toBeCloseTo(2 * two.riskUsd, 6);
    expect(two.why).not.toMatch(/at once/);
  });
});
