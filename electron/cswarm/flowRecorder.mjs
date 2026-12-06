// The order-flow recorder: the 10-second order-flow candles for the edge finder's coins, built
// whether or not the crypto swarm is running.
//
// The swarm builds them from the trades it streams — but only while it runs, and only for its own
// coins. This fills the rest: every coin the edge finder breeds on at the 10-second pace that the
// swarm is not streaming right now gets a trades-only feed from Hyperliquid (no order book, no price
// polling: the lightest feed there is), its trades are turned into 10-second candles (FlowBars) and
// saved once a minute. When the swarm starts streaming a coin, the recorder lets it go (the swarm
// records it then); when the swarm stops, the recorder picks it up again. A candle the two hand over
// between is left out, never guessed.
import { FlowBars } from './flowBars.mjs';
import { symbolFor } from './cswarm.mjs';

export class FlowRecorder {
  /**
   * @param o.ccxt     the exchange service (subscribe / unsubscribe)
   * @param o.save     (coin, bars) => void — saves closed 10-second candles
   * @param o.coins    () => the coins wanted (the edge finder's, when it breeds at the 10-second pace)
   * @param o.covered  () => the coins the swarm is streaming now (it records those itself)
   */
  constructor({ ccxt, save, coins, covered = () => [], now = Date.now, exchangeId = 'hyperliquid', log = () => {} }) {
    this.ccxt = ccxt;
    this.save = save;
    this.coinsFn = coins;
    this.coveredFn = covered;
    this.now = now;
    this.exchangeId = exchangeId;
    this.logFn = log;
    /** coin → { bars: FlowBars, feed: state, error } */
    this.feeds = new Map();
  }

  /** the coins recorded now */
  get recording() {
    return [...this.feeds.keys()];
  }

  /** start the feeds wanted and stop the rest (call every minute; also saves what has closed) */
  sync() {
    const covered = new Set((this.coveredFn() ?? []).map((c) => String(c).toUpperCase()));
    const want = new Set((this.coinsFn() ?? []).map((c) => String(c).toUpperCase()).filter((c) => c && !covered.has(c)));
    for (const coin of [...this.feeds.keys()]) if (!want.has(coin)) this.drop(coin);
    for (const coin of want) if (!this.feeds.has(coin)) this.add(coin);
    this.flush();
  }

  add(coin) {
    const f = { bars: new FlowBars(), feed: 'connecting', error: null };
    this.feeds.set(coin, f);
    this.ccxt.subscribe(
      this.sid(coin),
      this.exchangeId,
      symbolFor(coin, this.exchangeId),
      (m) => {
        if (this.feeds.get(coin) !== f) return;
        if (m.kind === 'status') {
          // candles count only while the feed is open without a break
          if (m.state === 'open' && f.feed !== 'open') f.bars.opened(this.now());
          else if (m.state !== 'open') f.bars.broke();
          f.feed = m.state;
          f.error = m.error ?? null;
        } else if (m.kind === 'trades') for (const t of m.trades) f.bars.onTrade(t.t, t.p, t.q, t.s === 'buy');
      },
      { tradesOnly: true },
    );
  }

  drop(coin) {
    const f = this.feeds.get(coin);
    if (!f) return;
    this.saveFrom(coin, f);
    this.feeds.delete(coin);
    this.ccxt.unsubscribe(this.sid(coin));
  }

  /** the candles closed since the last look, saved */
  flush() {
    for (const [coin, f] of this.feeds) this.saveFrom(coin, f);
  }

  saveFrom(coin, f) {
    const bars = f.bars.take(this.now());
    if (!bars.length) return;
    try {
      this.save(coin, bars);
    } catch (err) {
      this.logFn('warn', `order-flow recorder (${coin}): ${err?.message ?? err}`);
    }
  }

  stop() {
    for (const coin of [...this.feeds.keys()]) this.drop(coin);
  }

  state() {
    return [...this.feeds].map(([coin, f]) => ({ coin, feed: f.feed, error: f.error }));
  }

  sid(coin) {
    return `flowrec-${coin}`;
  }
}
