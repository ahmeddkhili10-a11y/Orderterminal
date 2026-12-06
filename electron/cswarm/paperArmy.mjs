// The army's recruits, paper-traded live by the swarm — never an order, never the account.
//
// A scalping strategy waits weeks for 25 trades on fresh candles on its own few coins. Here the
// swarm trades it on paper, live, on EVERY coin it watches, from the same signals a deployed
// strategy would act on (its entry, its stop, its target, its holding time), with the market's
// real prices — and charges it harder than the tests do: the taker fee and the slippage on both
// sides of every trade. Its record goes to the edge finder, where 25 paper trades in profit and as
// steady as a proven strategy must be are a second route to proven — and losing on paper fades it.
//
// Pure (the clock and the prices are passed in): open on a signal, close on the stop, the target
// or the time limit, and keep each recruit's record.

const DAY = 86_400_000;
const dayOf = (t) => Math.floor(t / DAY);

export class PaperArmy {
  /** @param o.feeBps  @param o.slipBps  costs a side, in basis points */
  constructor({ feeBps = 4.5, slipBps = 2 } = {}, saved = null) {
    this.costs = (2 * (feeBps + slipBps)) / 1e4;
    /** open paper trades: { rid, coin, side, entry, stop, target, until, at } */
    this.open = saved?.open ?? [];
    /** each recruit's record: { trades, wins, ret, first, last, days: { [day]: ret } } */
    this.recs = saved?.recs ?? {};
  }

  isOpen(rid, coin) {
    return this.open.some((p) => p.rid === rid && p.coin === coin);
  }

  /** a recruit's signal on a coin: a paper trade at the price now (its stop and target moved with it) */
  enter(rid, coin, sig, price, holdMs, now) {
    if (this.isOpen(rid, coin) || !(price > 0)) return false;
    const shift = price - sig.price;
    this.open.push({ rid, coin, side: sig.side, entry: price, stop: sig.stop + shift, target: Number.isFinite(sig.target) ? sig.target + shift : null, until: now + Math.max(60_000, holdMs), at: now });
    return true;
  }

  /** prices now: paper trades that hit their stop or target, or ran out of time, are closed — returns those closed */
  tick(priceOf, now) {
    const closed = [];
    this.open = this.open.filter((p) => {
      const px = priceOf(p.coin);
      if (!(px > 0)) return now < p.until + 10 * 60_000 || (this.close(p, p.entry, now, 'no price'), closed.push(p), false);
      const long = p.side === 'buy';
      const hitStop = long ? px <= p.stop : px >= p.stop;
      const hitTarget = p.target !== null && (long ? px >= p.target : px <= p.target);
      if (!hitStop && !hitTarget && now < p.until) return true;
      // the stop fills at the stop (or worse, if the price gapped past it); the target at the target
      const exit = hitStop ? (long ? Math.min(px, p.stop) : Math.max(px, p.stop)) : hitTarget ? p.target : px;
      this.close(p, exit, now, hitStop ? 'stop' : hitTarget ? 'target' : 'time');
      closed.push(p);
      return false;
    });
    return closed;
  }

  close(p, exit, now, why) {
    const dir = p.side === 'buy' ? 1 : -1;
    const ret = (dir * (exit - p.entry)) / p.entry - this.costs;
    const r = (this.recs[p.rid] ??= { trades: 0, wins: 0, ret: 0, first: now, last: now, days: {} });
    r.trades++;
    if (ret > 0) r.wins++;
    r.ret += ret;
    r.last = now;
    const d = dayOf(now);
    r.days[d] = (r.days[d] ?? 0) + ret;
    p.exit = exit;
    p.ret = ret;
    p.why = why;
  }

  /** each recruit's record, as the edge finder reads it: trades, return, win rate, a year's Sharpe from its daily results */
  records(now, ids = null) {
    const out = {};
    for (const [rid, r] of Object.entries(this.recs)) {
      if (ids && !ids.has(rid)) continue;
      const d0 = dayOf(r.first);
      const d1 = dayOf(now);
      const n = Math.max(1, d1 - d0 + 1);
      const xs = Array.from({ length: n }, (_, i) => r.days[d0 + i] ?? 0);
      const mean = xs.reduce((a, b) => a + b, 0) / n;
      const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
      out[rid] = { trades: r.trades, ret: r.ret, winRate: r.trades ? r.wins / r.trades : 0, sharpe: sd > 0 ? (mean / sd) * Math.sqrt(365) : 0, days: n, at: now };
    }
    return out;
  }

  /** recruits that are gone (joined the army, faded, dropped): forgotten, their open paper trades too */
  keepOnly(ids) {
    this.open = this.open.filter((p) => ids.has(p.rid));
    for (const rid of Object.keys(this.recs)) if (!ids.has(rid)) delete this.recs[rid];
  }

  toJSON() {
    return { open: this.open, recs: this.recs };
  }
}
