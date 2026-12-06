// The crypto swarm's risk manager: it compounds and it keeps the account alive.
//
// Compounding: every trade risks a share of what the account is worth NOW, so
// wins grow the next trade and losses shrink it (fixed-fractional sizing;
// Kelly 1956, and the fractional-Kelly practice of Thorp and MacLean & Ziemba —
// a quarter of the Kelly bet keeps most of the growth for far less ruin risk).
// Its leverage is a consequence of the stop, never a target: the position is
// sized from the risk, then capped by the leverage allowed.
//
// Staying alive: a daily loss limit, size cuts in a drawdown, a pause after a
// losing streak, an account floor that rises with profits (once the account is
// 1.25× its start, it stops trading before giving back more than a fifth of its
// high), and at most a few positions at once.

export const RISK_DEFAULTS = {
  /** % of the account risked on a trade (loss at the stop), before the multipliers */
  riskPct: 1,
  minRiskPct: 0.25,
  maxRiskPct: 2,
  /** share of the Kelly bet, once there are minTrades closed trades */
  kellyShare: 0.25,
  minTrades: 20,
  /** all open positions together at most this × the account; each coin at most perCoinLeverage × */
  maxLeverage: 3,
  perCoinLeverage: 3,
  maxOpen: 2,
  /**
   * the army's lean: at most this many positions on the same side across coins that move together
   * (correlation `leanCorr` or more) — 0: half the slots, at least two
   */
  maxLean: 0,
  leanCorr: 0.6,
  /** no new trade for the day once the day is down this % */
  dailyLossPct: 5,
  /** three-quarter size this far under the high, half size at ddCut2 */
  ddCut1: 0.1,
  ddCut2: 0.2,
  /** losses in a row → pause */
  lossStreak: 3,
  pauseMin: 60,
  /** stop trading under this share of the start… */
  floorShare: 0.7,
  /** …and once the account reaches lockAt × start, under lockShare × its high */
  lockAt: 1.25,
  lockShare: 0.8,
  /** the exchange's smallest order (Hyperliquid: $10) */
  minNotional: 10,
};

const localDay = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

export function newBook(start, now = Date.now()) {
  return { start, peak: start, floor: 0, dayKey: localDay(now), dayStart: start, streak: 0, pausedUntil: 0, closedR: [], createdAt: now, dayAt: now, peakAt: now };
}

/** Follow the account: its high, the day, the floor. */
export function updateBook(book, equity, cfg = RISK_DEFAULTS, now = Date.now()) {
  const b = { ...book };
  if (!(equity > 0)) return b;
  if (!(b.start > 0)) b.start = equity;
  if (!(b.peak >= equity)) b.peakAt = now;
  b.peak = Math.max(b.peak || equity, equity);
  const day = localDay(now);
  if (b.dayKey !== day) {
    b.dayKey = day;
    b.dayStart = equity;
    b.dayAt = now;
  }
  const base = b.start * cfg.floorShare;
  const lock = b.peak >= b.start * cfg.lockAt ? Math.max(b.start, b.peak * cfg.lockShare) : 0;
  b.floor = Math.max(b.floor || 0, base, lock);
  return b;
}

/**
 * Money moved in or out (a deposit, a withdrawal, a transfer — not a gain or a loss): the record
 * moves with it. With `at` (when the money moved), only what was set before then moves: today's
 * starting value already includes a withdrawal made before the day began, the high one made
 * before the high was reached — moving those as well would count it twice.
 */
export function shiftBook(book, moved, at = Infinity) {
  const after = (t) => !(t > 0) || at >= t;
  const b = { ...book };
  if (after(book.createdAt)) {
    b.start = book.start + moved;
    b.floor = Math.max(0, (book.floor || 0) + moved);
  }
  if (after(book.peakAt)) b.peak = book.peak + moved;
  if (after(book.dayAt)) b.dayStart = book.dayStart + moved;
  return b;
}

/** After a trade closes. */
export function recordClose(book, r, cfg = RISK_DEFAULTS, now = Date.now()) {
  const streak = r < 0 ? book.streak + 1 : 0;
  return {
    ...book,
    streak,
    pausedUntil: cfg.lossStreak > 0 && streak >= cfg.lossStreak ? now + cfg.pauseMin * 60_000 : book.pausedUntil,
    closedR: [...book.closedR, r].slice(-50),
  };
}

/** Why the swarm may not open a trade now (null = it may). */
export function riskGate(book, equity, openCount, cfg = RISK_DEFAULTS, now = Date.now()) {
  if (!(equity > 0)) return 'the account value is not known yet';
  if (book.pausedUntil > now) return `${book.streak} losses in a row — pausing until ${new Date(book.pausedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  if (book.dayStart > 0 && (book.dayStart - equity) / book.dayStart >= cfg.dailyLossPct / 100) return `down ${(((book.dayStart - equity) / book.dayStart) * 100).toFixed(1)}% today — the daily limit is ${cfg.dailyLossPct}%; back tomorrow`;
  if (book.floor > 0 && equity < book.floor) return `the account ($${equity.toFixed(2)}) is under its floor ($${book.floor.toFixed(2)}) — protecting what is left`;
  if (openCount >= cfg.maxOpen) return `${openCount} positions open — the most at once is ${cfg.maxOpen}`;
  return null;
}

/** the correlation of two return series over their last common stretch (null under 20 points) */
export function corrOf(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 20) return null;
  const x = a.slice(-n);
  const y = b.slice(-n);
  const mx = x.reduce((p, q) => p + q, 0) / n;
  const my = y.reduce((p, q) => p + q, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}

/** the most positions allowed on one side across coins that move together */
export const leanCapOf = (cfg = RISK_DEFAULTS) => (cfg.maxLean > 0 ? cfg.maxLean : Math.max(2, Math.ceil((cfg.maxOpen ?? 2) / 2)));

/**
 * The army's lean: a new position may not push too many positions onto the same side across coins
 * that move together — five longs on BTC, ETH and SOL are one big bet on crypto going up, whatever
 * the number of strategies behind them. Each open position on the same side counts by how closely
 * its coin moves with the new one (a coin with too little history counts in full: assumed to move
 * with it, the safe side). Returns why it is refused, or null.
 * @param open [{ coin, side }]  @param cand { coin, side }  @param corr (a, b) => correlation | null
 */
export function leanGate(open, cand, corr, cfg = RISK_DEFAULTS) {
  const cap = leanCapOf(cfg);
  const thr = cfg.leanCorr ?? 0.6;
  let lean = 0;
  const with_ = [];
  for (const p of open) {
    if (p.side !== cand.side) continue;
    const c = p.coin === cand.coin ? 1 : corr(p.coin, cand.coin);
    const w = c === null || !Number.isFinite(c) ? 1 : c >= thr ? c : 0;
    if (w > 0) {
      lean += w;
      with_.push(p.coin);
    }
  }
  if (lean + 1 > cap + 1e-9) return `the army already leans ${cand.side === 'buy' ? 'long' : 'short'} on ${[...new Set(with_)].join(', ')} — coins that move with ${cand.coin}; at most ${cap} on one side at once`;
  return null;
}

/** the army's lean now: positions long and short, and the most on one side */
export function leanOf(open, cfg = RISK_DEFAULTS) {
  return { long: open.filter((p) => p.side === 'buy').length, short: open.filter((p) => p.side === 'sell').length, cap: leanCapOf(cfg) };
}

/** Kelly from the record: the fraction of the account a 1R bet should risk (0 without an edge). */
export function kellyOf(rs) {
  const wins = rs.filter((r) => r > 0);
  const losses = rs.filter((r) => r <= 0);
  if (!wins.length || !losses.length) return null;
  const p = wins.length / rs.length;
  const W = wins.reduce((a, b) => a + b, 0) / wins.length;
  const L = Math.max(0.1, -losses.reduce((a, b) => a + b, 0) / losses.length);
  // bet risking L to win W: f* = p/L − (1−p)/W
  return Math.max(0, p / L - (1 - p) / W);
}

/**
 * The position size for a candidate.
 * @param o { price, stop, side, equity, book, openNotional, expR, maxLev, sizeMult, probation }
 * @returns {{ qty, notional, riskUsd, riskPct, mult, lev, why } | { skip: string }}
 */
export function sizeTrade(o, cfg = RISK_DEFAULTS) {
  const { price, stop, equity, book } = o;
  const unit = Math.abs(price - stop);
  if (!(unit > 0) || !(price > 0) || !(equity > 0)) return { skip: 'no stop distance or no account value' };
  const notes = [];
  let mult = 1;
  const k = book.closedR.length >= cfg.minTrades ? kellyOf(book.closedR) : null;
  if (k !== null) {
    const kellyRisk = k * cfg.kellyShare * 100;
    const m = Math.max(0.5, Math.min(1.5, kellyRisk / cfg.riskPct));
    mult *= m;
    notes.push(`edge ${m.toFixed(2)}×`);
  }
  const dd = book.peak > 0 ? (book.peak - equity) / book.peak : 0;
  if (dd >= cfg.ddCut2) (mult *= 0.5), notes.push(`drawdown ${(dd * 100).toFixed(0)}%: half size`);
  else if (dd >= cfg.ddCut1) (mult *= 0.75), notes.push(`drawdown ${(dd * 100).toFixed(0)}%: ¾ size`);
  // a Lab strategy's own tested sizing (volatility target or VaR budget) may only ask for LESS:
  // the risk manager decides the size, and a strategy never overrules it
  if (Number.isFinite(o.sizeMult) && o.sizeMult < 1) {
    const m = Math.max(0.5, o.sizeMult);
    mult *= m;
    notes.push(`strategy asks for ${m.toFixed(2)}× in this volatility`);
  }
  // a newly deployed Lab strategy is on probation: a quarter of the size until its first live trades match its test
  if (Number.isFinite(o.probation) && o.probation < 1) {
    mult *= Math.max(0.1, o.probation);
    notes.push(`on probation: ${o.probation <= 0.25 ? '¼' : `${o.probation.toFixed(2)}×`} size until its live trades match its test`);
  }
  if (Number.isFinite(o.expR)) {
    if (o.expR >= 0.3) (mult *= 1.15), notes.push('strong odds +15%');
    else if (o.expR < 0) (mult *= 0.75), notes.push('weak odds −25%');
  }
  // more positions at once (a scalping army): each risks less, so all of them together never risk
  // more than two trades did — the account's risk stays the same however many slots there are
  const slots = Math.max(1, cfg.maxOpen ?? 2);
  if (slots > 2) {
    mult *= 2 / slots;
    notes.push(`${slots} at once: ${Math.round((2 / slots) * 100)}% of the usual risk each`);
  }
  const riskPct = Math.max(Math.min(cfg.minRiskPct, (cfg.riskPct * 2) / slots), Math.min(cfg.maxRiskPct, cfg.riskPct * mult));
  const riskUsd = (equity * riskPct) / 100;
  let qty = riskUsd / unit;
  const lev = Math.max(1, Math.min(cfg.perCoinLeverage, o.maxLev ?? cfg.perCoinLeverage));
  const room = Math.max(0, equity * cfg.maxLeverage - (o.openNotional ?? 0));
  const cap = Math.min(equity * lev, room);
  if (qty * price > cap) {
    qty = cap / price;
    notes.push(`capped at ${(cap / equity).toFixed(1)}× leverage`);
  }
  if (qty * price < cfg.minNotional) {
    // the smallest order: take it only if its risk stays within the limit
    const minQty = (cfg.minNotional * 1.02) / price;
    const minRisk = minQty * unit;
    if (minRisk > (equity * cfg.maxRiskPct) / 100) return { skip: `the smallest order ($${cfg.minNotional}) would risk ${((minRisk / equity) * 100).toFixed(1)}% of the account — over the ${cfg.maxRiskPct}% limit; a tighter stop or a bigger account is needed` };
    if (minQty * price > cap) return { skip: `the smallest order ($${cfg.minNotional}) needs more leverage than allowed` };
    qty = minQty;
    notes.push(`the $${cfg.minNotional} minimum`);
  }
  const notional = qty * price;
  return { qty, notional, riskUsd: qty * unit, riskPct: ((qty * unit) / equity) * 100, mult, lev: notional / equity, why: notes.join(', ') };
}
