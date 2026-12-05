import { describe, expect, it } from 'vitest';
import { inPool } from './lab.mjs';

describe('the edge finder loads several coins at once', () => {
  it('four at a time, the answers in the coins’ order, about four times faster', async () => {
    let running = 0;
    let most = 0;
    const coins = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'BNB', 'AVAX', 'LINK'];
    const t0 = Date.now();
    const out = await inPool(coins, 4, async (c, i) => {
      running++;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 60 - i * 5));
      running--;
      return c.toLowerCase();
    });
    expect(out).toEqual(coins.map((c) => c.toLowerCase()));
    expect(most).toBe(4);
    expect(Date.now() - t0).toBeLessThan(60 * 8 * 0.6);
  });
});
