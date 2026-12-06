import { describe, expect, it } from 'vitest';
import { corrOf, leanCapOf, leanGate, leanOf, RISK_DEFAULTS } from './risk.mjs';

const cfg = (o = {}) => ({ ...RISK_DEFAULTS, ...o });
// BTC, ETH, SOL move together; DOGE moves on its own
const C = { 'BTC|ETH': 0.85, 'BTC|SOL': 0.8, 'ETH|SOL': 0.82, 'BTC|DOGE': 0.2, 'DOGE|ETH': 0.25, 'DOGE|SOL': 0.1 };
const corr = (a, b) => C[a < b ? `${a}|${b}` : `${b}|${a}`] ?? null;
const pos = (coin, side) => ({ coin, side });

describe('the army’s lean: never one big bet on crypto going one way', () => {
  it('half the slots on one side across coins that move together (at least two), or what you set', () => {
    expect(leanCapOf(cfg({ maxOpen: 8 }))).toBe(4);
    expect(leanCapOf(cfg({ maxOpen: 5 }))).toBe(3);
    expect(leanCapOf(cfg({ maxOpen: 2 }))).toBe(2);
    expect(leanCapOf(cfg({ maxOpen: 8, maxLean: 3 }))).toBe(3);
  });

  it('a fourth long on coins that move with BTC is refused at three a side; a coin of its own, or the other side, is not', () => {
    const c = cfg({ maxOpen: 6 });
    const open = [pos('ETH', 'buy'), pos('SOL', 'buy'), pos('AVAX', 'buy')];
    // AVAX's history is not known yet: counted as moving with it (the safe side)
    expect(leanGate(open, pos('BTC', 'buy'), corr, c)).toMatch(/already leans long on ETH, SOL, AVAX — coins that move with BTC; at most 3 on one side/);
    expect(leanGate(open, pos('BTC', 'sell'), corr, c)).toBeNull();
    expect(leanGate(open, pos('DOGE', 'buy'), (a, b) => (a === 'AVAX' || b === 'AVAX' ? 0.1 : corr(a, b)), c)).toBeNull();
    // two longs leave room for a third
    expect(leanGate(open.slice(0, 2), pos('BTC', 'buy'), corr, c)).toBeNull();
  });

  it('the lean on the screen, and how closely two coins move', () => {
    expect(leanOf([pos('ETH', 'buy'), pos('SOL', 'buy'), pos('DOGE', 'sell')], cfg({ maxOpen: 8 }))).toEqual({ long: 2, short: 1, cap: 4 });
    const a = Array.from({ length: 60 }, (_, i) => Math.sin(i));
    expect(corrOf(a, a.map((x) => 2 * x))).toBeCloseTo(1, 9);
    expect(corrOf(a, a.map((x) => -x))).toBeCloseTo(-1, 9);
    expect(corrOf(a.slice(0, 10), a.slice(0, 10))).toBeNull();
  });
});
