// The 10-second order-flow candles on disk: the swarm saves them, the database worker reads them back
// (joined with candles built from the trades the charts recorded) packed for the edge finder, and
// anything older than a month goes.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Db } from './db.mjs';

const S = 10_000;
let dir;
let file;
let db;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'novus-flow-'));
  file = join(dir, 'test.sqlite');
  db = new Db(file);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const ask = (msg) =>
  new Promise((resolve, reject) => {
    const w = new Worker(new URL('./dbWorker.mjs', import.meta.url));
    w.once('message', (m) => {
      void w.terminate();
      m.error ? reject(new Error(m.error)) : resolve(m);
    });
    w.once('error', reject);
    w.postMessage({ id: 1, file, ...msg });
  });

describe('order-flow candles on disk', () => {
  it('saved once (a repeat is ignored), read back in order, with the counts per coin', () => {
    const t0 = Date.now() - (Date.now() % S) - 100 * S;
    const bars = [0, 1, 2].map((i) => ({ time: t0 + i * S, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 + i, buyVol: 4 }));
    db.recordFlowBars('BTC', bars);
    db.recordFlowBars('BTC', [{ ...bars[1], volume: 999 }]);
    const back = db.flowBars('BTC', t0 + S);
    expect(back.map((b) => b.volume)).toEqual([11, 12]);
    expect(back[0]).toEqual({ ...bars[1] });
    expect(db.flowStats()).toEqual([{ coin: 'BTC', n: 3, first: t0, last: t0 + 2 * S }]);
  });

  it('the database worker joins saved candles with those built from recorded trades, packed seven a candle; old ones are pruned', async () => {
    const t0 = Date.now() - (Date.now() % S) - 200 * S;
    // recorded trades (the charts'), covering the first two candles
    db.recordTrades('hyperliquid', 'BTC', [
      { t: t0 + 100, p: 100, q: 2, s: 'buy' },
      { t: t0 + S + 100, p: 101, q: 1, s: 'sell' },
    ]);
    // the swarm's own candles: the second (it wins where both have one) and a third
    db.recordFlowBars('BTC', [
      { time: t0 + S, open: 101, high: 101, low: 101, close: 101, volume: 5, buyVol: 5 },
      { time: t0 + 2 * S, open: 102, high: 102, low: 102, close: 102, volume: 3, buyVol: 1 },
    ]);
    const { packed } = await ask({ type: 'flow', coin: 'BTC', from: t0 });
    expect(packed.length).toBe(3 * 7);
    expect(Array.from(packed.slice(0, 7))).toEqual([t0, 100, 100, 100, 100, 2, 2]);
    expect(Array.from(packed.slice(7, 14))).toEqual([t0 + S, 101, 101, 101, 101, 5, 5]);
    expect(packed[14]).toBe(t0 + 2 * S);
    const { deleted } = await ask({ type: 'flowPrune', olderThan: t0 + 2 * S });
    expect(deleted).toBe(1);
    expect(db.flowBars('BTC').map((b) => b.time)).toEqual([t0 + 2 * S]);
  });
});
