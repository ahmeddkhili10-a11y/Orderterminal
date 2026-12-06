// The scalping army, tested trade by trade.
//
// Judged day by day, two scalpers that each trade ten times a day look like they fit together even
// when they want the same coin at the same minute, or all go long at once. So each scalping
// strategy keeps its actual trades from the data it never saw and the fresh data since (when each
// opened and closed, on which coin, which way, what it made) — and an army is judged by replaying
// every member's trades in time order under the swarm's real rules:
//
//   - each member trades only its own coins;
//   - one position per coin (the first signal takes it, a later one is lost);
//   - at most one position per member slot at once;
//   - at most half the slots on one side at once (crypto moves together: the army's lean).
//
// What is left is what the army would really have made, hour by hour: its Sharpe, worst drop,
// return, win rate and trades a day — and how many trades the rules cost it.

const MIN = 60_000;
const HOUR = 3_600_000;

/** a strategy's trades, compact (saved with it): coin names, then five numbers a trade */
export interface Tape {
  coins: string[];
  /** per trade: entry (minutes since 1970), minutes held, coin index, side (1 long, −1 short), return ×1e6 */
  rows: number[];
}

export interface TapeTrade {
  t0: number;
  t1: number;
  coin: string;
  side: 1 | -1;
  ret: number;
}

/**
 * The trades of a run, compact: entry at the entry candle's open, held to the end of the exit
 * candle (a slot is taken for the whole candle). The most recent `keep` are kept.
 */
export function tapeOf(per: { m: { coin: string; bars: ArrayLike<{ time: number }> }; bt: { trades: { side: 1 | -1; entryI: number; exitI: number; ret: number }[] } }[], tfMs: number, keep = 600): Tape | undefined {
  const all: TapeTrade[] = [];
  for (const q of per) {
    const b = q.m.bars;
    for (const tr of q.bt.trades) {
      const e = b[tr.entryI];
      const x = b[Math.min(b.length - 1, tr.exitI)];
      if (!e || !x || !Number.isFinite(tr.ret)) continue;
      all.push({ t0: e.time, t1: Math.max(e.time + MIN, x.time + tfMs), coin: q.m.coin, side: tr.side, ret: tr.ret });
    }
  }
  if (!all.length) return undefined;
  all.sort((a, b) => a.t0 - b.t0);
  const kept = all.slice(-keep);
  const coins = [...new Set(kept.map((t) => t.coin))];
  const idx = new Map(coins.map((c, i) => [c, i]));
  const rows: number[] = [];
  for (const t of kept) rows.push(Math.floor(t.t0 / MIN), Math.max(1, Math.round((t.t1 - t.t0) / MIN)), idx.get(t.coin)!, t.side, Math.round(t.ret * 1e6));
  return { coins, rows };
}

/** a tape's trades (and the fresh-data tape's after it, never overlapping), in time order */
export function tradesOf(...tapes: (Tape | undefined | null)[]): TapeTrade[] {
  const out: TapeTrade[] = [];
  for (const tp of tapes) {
    if (!tp?.rows?.length) continue;
    for (let i = 0; i + 4 < tp.rows.length; i += 5) {
      const t0 = tp.rows[i] * MIN;
      out.push({ t0, t1: t0 + tp.rows[i + 1] * MIN, coin: tp.coins[tp.rows[i + 2]], side: tp.rows[i + 3] > 0 ? 1 : -1, ret: tp.rows[i + 4] / 1e6 });
    }
  }
  out.sort((a, b) => a.t0 - b.t0);
  // the same trade in both (the fresh data overlapping the unseen stretch): kept once
  return out.filter((t, i) => i === 0 || !(t.t0 === out[i - 1].t0 && t.coin === out[i - 1].coin && t.side === out[i - 1].side));
}

export interface ArmyReplay {
  sharpe: number;
  maxDD: number;
  /** a year's return, each member at its share */
  ret: number;
  winRate: number | null;
  perDay: number;
  days: number;
  /** trades the army took, and those the rules turned away */
  taken: number;
  lost: { coin: number; slots: number; lean: number };
  /** the most positions open at once */
  peak: number;
}

/** the most positions on one side at once for this many slots (the swarm's default) */
export const leanCap = (slots: number) => Math.max(2, Math.ceil(slots / 2));

/**
 * Every member's trades replayed in time order under the swarm's rules (see above).
 * @param members each with its trades, its own coins and its share (weights summing to 1)
 */
export function armyReplay(members: { id: string; trades: TapeTrade[]; coins: string[]; weight: number }[], { slots = Math.min(8, members.length), lean = leanCap(Math.min(8, members.length)) } = {}): ArmyReplay | null {
  const all: (TapeTrade & { k: number })[] = [];
  members.forEach((m, k) => {
    const own = new Set(m.coins);
    for (const t of m.trades) if (own.has(t.coin)) all.push({ ...t, k });
  });
  if (!all.length) return null;
  // a time tie goes to the member listed first (the stronger one)
  all.sort((a, b) => a.t0 - b.t0 || a.k - b.k);
  const open: { t1: number; coin: string; side: 1 | -1 }[] = [];
  const lost = { coin: 0, slots: 0, lean: 0 };
  const taken: (TapeTrade & { k: number })[] = [];
  let peak = 0;
  for (const t of all) {
    for (let i = open.length - 1; i >= 0; i--) if (open[i].t1 <= t.t0) open.splice(i, 1);
    if (open.some((o) => o.coin === t.coin)) {
      lost.coin++;
      continue;
    }
    if (open.length >= slots) {
      lost.slots++;
      continue;
    }
    if (open.filter((o) => o.side === t.side).length >= lean) {
      lost.lean++;
      continue;
    }
    open.push({ t1: t.t1, coin: t.coin, side: t.side });
    peak = Math.max(peak, open.length);
    taken.push(t);
  }
  if (!taken.length) return null;
  // hour by hour: each trade's result lands in the hour it closed, at its member's share
  const h0 = Math.floor(Math.min(...taken.map((t) => t.t0)) / HOUR);
  const h1 = Math.floor(Math.max(...taken.map((t) => t.t1)) / HOUR);
  const xs = new Array<number>(h1 - h0 + 1).fill(0);
  for (const t of taken) xs[Math.floor(t.t1 / HOUR) - h0] += t.ret * members[t.k].weight;
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
  let e = 1;
  let pk = 1;
  let dd = 0;
  for (const r of xs) {
    e *= 1 + r;
    pk = Math.max(pk, e);
    dd = Math.max(dd, 1 - e / pk);
  }
  const days = n / 24;
  return {
    sharpe: sd > 0 ? (mean / sd) * Math.sqrt(24 * 365) : 0,
    maxDD: dd,
    ret: mean * 24 * 365,
    winRate: taken.filter((t) => t.ret > 0).length / taken.length,
    perDay: taken.length / Math.max(1, days),
    days,
    taken: taken.length,
    lost,
    peak,
  };
}
