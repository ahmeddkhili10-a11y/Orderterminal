// Candles built from the live trade stream, so the swarm needs no candle requests to keep its
// strategies (and the army's recruits) up to date: Hyperliquid streams every trade of every coin
// it watches, free of the request limit; a candle is just those trades bucketed by time.
//
// A candle is used only when the stream covered all of it (from the moment the stream was last
// open without a break): a candle missing trades is never passed on, and the swarm asks the
// exchange for it instead. Buckets of one minute are kept for six hours; any candle size that is
// a whole number of minutes is built from them.

const MIN = 60_000;

export class TapeBars {
  constructor({ keepMs = 6 * 3_600_000 } = {}) {
    this.keepMs = keepMs;
    /** minute start → [open, high, low, close, volume] */
    this.m = new Map();
    /** candles from this time on were covered by the stream without a break (null: not covered) */
    this.from = null;
    this.last = 0;
  }

  /** the stream (re)opened: only minutes that start after now are complete */
  opened(now) {
    this.from = Math.ceil((now + 1) / MIN) * MIN;
  }

  /** the stream broke: nothing is covered until it opens again */
  broke() {
    this.from = null;
  }

  onTrade(t, p, q) {
    if (!(p > 0) || !(q > 0) || !Number.isFinite(t)) return;
    const k = Math.floor(t / MIN) * MIN;
    const b = this.m.get(k);
    if (!b) this.m.set(k, [p, p, p, p, q]);
    else {
      if (p > b[1]) b[1] = p;
      if (p < b[2]) b[2] = p;
      b[3] = p;
      b[4] += q;
    }
    if (t > this.last) {
      this.last = t;
      const old = t - this.keepMs;
      for (const key of this.m.keys()) {
        if (key >= old) break;
        this.m.delete(key);
      }
    }
  }

  /**
   * Closed candles of `tfMs` (a whole number of minutes) that start after `after`, every one fully
   * covered by the stream — or null if one of them is not (the exchange is asked instead).
   */
  closedSince(tfMs, after, now) {
    if (this.from === null || tfMs % MIN) return null;
    const first = Math.floor(after / tfMs) * tfMs + tfMs;
    // the first candle wanted must lie wholly inside the stream's unbroken stretch
    if (first < this.from) return null;
    const out = [];
    for (let t0 = first; t0 + tfMs <= now; t0 += tfMs) {
      let o = null;
      for (let k = t0; k < t0 + tfMs; k += MIN) {
        const b = this.m.get(k);
        if (!b) continue;
        if (!o) o = { time: t0, open: b[0], high: b[1], low: b[2], close: b[3], volume: b[4] };
        else {
          o.high = Math.max(o.high, b[1]);
          o.low = Math.min(o.low, b[2]);
          o.close = b[3];
          o.volume += b[4];
        }
      }
      if (o) out.push(o);
    }
    return out;
  }
}
