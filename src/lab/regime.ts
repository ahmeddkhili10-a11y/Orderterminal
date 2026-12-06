// The market's regime, and the regimes a strategy earns in.
//
// Every candle is read as one of four regimes, from the candles before it only (never a look ahead):
//   volatility  calm or wild — the last 14 candles' average true range against its usual level
//               (the median true range of the 200 before; wild when 10 % or more above it)
//   direction   trending or ranging — Kaufman's efficiency ratio over the last 30 candles: how
//               much of the path went somewhere (0.3 and over is a trend)
// A strategy's trades on data it never saw are split by the regime they entered in. A regime it
// clearly lost in (8 trades or more, and a loss in total) is one it sits out live: it trades only
// where it has made money. One with too few trades to judge is left open — and if every regime it
// traded in lost, nothing is blocked (that is not a regime problem, and the gauntlet judges it).

export type RegimeKey = 'calm-range' | 'calm-trend' | 'wild-range' | 'wild-trend';
export const REGIMES: RegimeKey[] = ['calm-range', 'calm-trend', 'wild-range', 'wild-trend'];
export const REGIME_WORDS: Record<RegimeKey, string> = {
  'calm-range': 'calm and ranging',
  'calm-trend': 'calm and trending',
  'wild-range': 'volatile and ranging',
  'wild-trend': 'volatile and trending',
};
/** candles needed before the first regime can be read */
export const REGIME_WARMUP = 215;
/** trades in a regime before it can be judged */
export const REGIME_MIN_TRADES = 8;

interface Bar {
  high: number;
  low: number;
  close: number;
}

/** the regime at candle `i`, from candles 0 … i−1 only; null while warming up */
export function regimeAt(bars: ArrayLike<Bar>, i: number): RegimeKey | null {
  if (i < REGIME_WARMUP || i > bars.length) return null;
  const tr = (k: number) => {
    const pc = bars[k - 1].close;
    return pc > 0 ? (Math.max(bars[k].high, pc) - Math.min(bars[k].low, pc)) / pc : 0;
  };
  let now = 0;
  for (let k = i - 14; k < i; k++) now += tr(k);
  now /= 14;
  const usual: number[] = [];
  for (let k = i - 214; k < i - 14; k++) usual.push(tr(k));
  usual.sort((a, b) => a - b);
  const median = usual[usual.length >> 1];
  const n = 30;
  let path = 0;
  for (let k = i - n; k < i; k++) path += Math.abs(bars[k].close - bars[k - 1].close);
  const er = path > 0 ? Math.abs(bars[i - 1].close - bars[i - 1 - n].close) / path : 0;
  return `${now > median * 1.1 ? 'wild' : 'calm'}-${er >= 0.3 ? 'trend' : 'range'}` as RegimeKey;
}

/** the regime now: after the last closed candle */
export const regimeNow = (bars: ArrayLike<Bar>) => regimeAt(bars, bars.length);

export interface RegimeBook {
  /** trades, total return and wins in each regime (on data it never saw) */
  stats: Partial<Record<RegimeKey, { n: number; ret: number; wins: number }>>;
  /** the regimes it sits out live */
  blocked: RegimeKey[];
}

/** a strategy's record by regime, from its trades on each coin's candles (entryI: the candle it entered on) */
export function regimeBook(per: { m: { bars: ArrayLike<Bar> }; bt: { trades: { entryI: number; ret: number }[] } }[]): RegimeBook {
  const stats: RegimeBook['stats'] = {};
  for (const { m, bt } of per)
    for (const t of bt.trades) {
      const k = regimeAt(m.bars, t.entryI);
      if (!k) continue;
      const s = (stats[k] ??= { n: 0, ret: 0, wins: 0 });
      s.n++;
      s.ret += t.ret;
      if (t.ret > 0) s.wins++;
    }
  const judged = REGIMES.filter((k) => (stats[k]?.n ?? 0) >= REGIME_MIN_TRADES);
  let blocked = judged.filter((k) => stats[k]!.ret <= 0);
  // it lost wherever it could be judged: not a regime problem — nothing is blocked
  if (blocked.length && blocked.length === judged.length) blocked = [];
  return { stats, blocked };
}

/** a strategy's rules as deployed: the regimes it sits out ride along, for the swarm to read (none: it trades in every one) */
export function withRegimes<S extends object>(spec: S, regimes?: { blocked?: RegimeKey[] } | null): S & { regimeBlock?: RegimeKey[] } {
  const b = (regimes?.blocked ?? []).filter((k) => REGIMES.includes(k));
  return b.length ? { ...spec, regimeBlock: b } : spec;
}

/** the regimes a strategy sits out, in words ("calm and ranging, wild and trending"), or '' */
export function regimeList(blocked?: RegimeKey[] | null): string {
  return (blocked ?? []).map((k) => REGIME_WORDS[k]).filter(Boolean).join(', ');
}
