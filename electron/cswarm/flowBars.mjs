// 10-second order-flow candles, built from trades: open, high, low, close, volume — and how much
// of the volume was aggressive BUYING (a trade that lifted the offer). Candles from an exchange
// never say who was aggressive; trades do. This is the data the second-level order-flow rules
// (absorption, stop sweeps, delta divergence) are bred and tested on.
//
// The swarm feeds every trade it streams; the trades the terminal records for its charts are folded
// in the same way. A stretch the stream did not cover (it was closed, or broke) is left out — never
// guessed — and a quiet 10 seconds inside a covered stretch is a flat candle with no volume.

export const FLOW_MS = 10_000;

/**
 * Trades → 10-second candles. `opened`/`broke` mark the stretches the stream covered; `take(now)`
 * hands over the candles that are over (for saving) and forgets them.
 */
export class FlowBars {
  constructor() {
    /** bucket start → [open, high, low, close, volume, buy volume] */
    this.b = new Map();
    /** candles from here on are covered by the stream (null: not covered) */
    this.from = null;
    /** the last candle handed over, and its close (a quiet stretch after it is flat at that price) */
    this.lastT = null;
    this.lastClose = null;
  }

  opened(now) {
    this.from = Math.ceil((now + 1) / FLOW_MS) * FLOW_MS;
    this.lastT = null;
  }

  broke() {
    this.from = null;
    this.b.clear();
    this.lastT = null;
  }

  /** a trade: time, price, size, and whether it was an aggressive buy */
  onTrade(t, p, q, buy) {
    if (this.from === null || !(p > 0) || !(q > 0) || !Number.isFinite(t) || t < this.from) return;
    const k = Math.floor(t / FLOW_MS) * FLOW_MS;
    if (this.lastT !== null && k <= this.lastT) return;
    const x = this.b.get(k);
    if (!x) this.b.set(k, [p, p, p, p, q, buy ? q : 0]);
    else {
      if (p > x[1]) x[1] = p;
      if (p < x[2]) x[2] = p;
      x[3] = p;
      x[4] += q;
      if (buy) x[5] += q;
    }
  }

  /** the candles over by `now` (quiet ones filled flat), oldest first: { time, open, high, low, close, volume, buyVol } */
  take(now) {
    if (this.from === null) return [];
    const end = Math.floor(now / FLOW_MS) * FLOW_MS;
    const keys = [...this.b.keys()].filter((k) => k < end).sort((a, b) => a - b);
    const out = [];
    let t = this.lastT !== null ? this.lastT + FLOW_MS : keys[0];
    if (t === undefined) return out;
    for (; t < end; t += FLOW_MS) {
      const x = this.b.get(t);
      if (x) {
        out.push({ time: t, open: x[0], high: x[1], low: x[2], close: x[3], volume: x[4], buyVol: x[5] });
        this.lastClose = x[3];
        this.b.delete(t);
      } else if (this.lastClose !== null) out.push({ time: t, open: this.lastClose, high: this.lastClose, low: this.lastClose, close: this.lastClose, volume: 0, buyVol: 0 });
      else continue;
      this.lastT = t;
    }
    return out;
  }
}

/**
 * Recorded trades (typed columns: time, price, size, side 1 = buy) → 10-second candles. A gap of
 * more than `gapMs` without a trade is a stretch not recorded: no candles are made for it.
 */
export function flowFromTrades(cols, gapMs = 120_000) {
  const out = [];
  const n = cols?.t?.length ?? 0;
  let cur = null;
  let prevT = null;
  for (let i = 0; i < n; i++) {
    const t = cols.t[i];
    const p = cols.p[i];
    const q = cols.q[i];
    if (!(p > 0) || !(q > 0)) continue;
    const k = Math.floor(t / FLOW_MS) * FLOW_MS;
    if (cur && k !== cur.time) {
      out.push(cur);
      // a quiet stretch inside the recording: flat candles; a long silence: a gap
      if (prevT !== null && t - prevT <= gapMs) for (let f = cur.time + FLOW_MS; f < k; f += FLOW_MS) out.push({ time: f, open: cur.close, high: cur.close, low: cur.close, close: cur.close, volume: 0, buyVol: 0 });
      cur = null;
    }
    if (!cur) cur = { time: k, open: p, high: p, low: p, close: p, volume: 0, buyVol: 0 };
    if (p > cur.high) cur.high = p;
    if (p < cur.low) cur.low = p;
    cur.close = p;
    cur.volume += q;
    if (cols.s[i] === 1) cur.buyVol += q;
    prevT = t;
  }
  if (cur) out.push(cur);
  return out;
}

/** two runs of candles joined: where both have a candle, the later run's wins */
export function joinFlow(a, b) {
  if (!a?.length) return b ?? [];
  if (!b?.length) return a;
  const m = new Map(a.map((x) => [x.time, x]));
  for (const x of b) m.set(x.time, x);
  return [...m.values()].sort((x, y) => x.time - y.time);
}
