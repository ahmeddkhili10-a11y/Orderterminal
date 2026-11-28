# Field manual · how to use it

<p class="lead">This is the field manual for the crypto swarm: a team of software agents that trade perpetual futures on Hyperliquid. Some agents propose trades, others vote, one decides the size and one can veto anything. Every component has a spec sheet: its job, inputs, outputs, rules, defaults and failure modes. Read it front to back once; after that, use it as a reference while you build.</p>

## The swarm on one page

<svg class="dia" viewBox="0 0 760 330" xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif">
<defs><marker id="g" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#3ddc97"/></marker></defs>
<rect width="760" height="330" rx="12" fill="#0d1117"/>
<g font-size="11.5" fill="#e6edf3">
<text x="20" y="30" fill="#8b949e" font-size="10.5" font-family="JetBrains Mono" letter-spacing="2">PER COIN: ONE FEED (TRADES · BOOK · LIQUIDATIONS · FUNDING)</text>
<rect x="20" y="45" width="160" height="128" rx="8" fill="#161b22" stroke="#30363d"/><text x="32" y="66" fill="#3ddc97" font-weight="700">Proposers</text>
<text x="32" y="88">Auctioneer (AMT)</text><text x="32" y="106">Trend (breakouts)</text><text x="32" y="124">Lab (deployed rules)</text><text x="32" y="150" fill="#8b949e" font-size="10.5">propose: side, price,</text><text x="32" y="164" fill="#8b949e" font-size="10.5">stop, target, why</text>
<rect x="214" y="45" width="220" height="250" rx="8" fill="#161b22" stroke="#30363d"/><text x="226" y="66" fill="#3ddc97" font-weight="700">Council (votes, weighted)</text>
<text x="226" y="90">proposer +1.5 · Trend ±1</text><text x="226" y="110">Tape ±1 · Micro ±1/+0.5</text><text x="226" y="130">Crowd −1/+0.5</text><text x="226" y="150">Forest ±(0.5 + trust)</text><text x="226" y="170">Risk +1</text>
<text x="226" y="198" fill="#ff8a95">vetoes: Guardian · Risk ·</text><text x="226" y="214" fill="#ff8a95">Forest (when trusted)</text>
<text x="226" y="242" fill="#ffc23d">trade when score ≥ 2</text><text x="226" y="262" fill="#8b949e" font-size="10.5">"as tested": only Guardian</text><text x="226" y="276" fill="#8b949e" font-size="10.5">and Risk can stop it</text>
<rect x="468" y="45" width="130" height="118" rx="8" fill="#161b22" stroke="#30363d"/><text x="480" y="66" fill="#3ddc97" font-weight="700">Risk manager</text>
<text x="480" y="88">size from the stop</text><text x="480" y="106">Kelly ¼ · drawdown</text><text x="480" y="124">probation · limits</text><text x="480" y="142">leverage caps</text>
<rect x="468" y="177" width="130" height="118" rx="8" fill="#161b22" stroke="#30363d"/><text x="480" y="198" fill="#3ddc97" font-weight="700">Execution</text>
<text x="480" y="220">Micro timing hold</text><text x="480" y="238">rest at the bid</text><text x="480" y="256">chase or skip</text><text x="480" y="274">exchange stop</text>
<rect x="628" y="45" width="112" height="250" rx="8" fill="#161b22" stroke="#30363d"/><text x="640" y="66" fill="#3ddc97" font-weight="700">After</text>
<text x="640" y="90">managed exits</text><text x="640" y="110">journal</text><text x="640" y="130">Telegram cards</text><text x="640" y="150">forest learns</text><text x="640" y="170">shadow book</text><text x="640" y="190">health checks</text>
</g>
<line x1="182" y1="110" x2="212" y2="110" stroke="#3ddc97" stroke-width="2" marker-end="url(#g)"/><line x1="436" y1="104" x2="466" y2="104" stroke="#3ddc97" stroke-width="2" marker-end="url(#g)"/><line x1="533" y1="164" x2="533" y2="176" stroke="#3ddc97" stroke-width="2" marker-end="url(#g)"/><line x1="600" y1="236" x2="626" y2="236" stroke="#3ddc97" stroke-width="2" marker-end="url(#g)"/>
</svg>

1. **Proposers** watch their coins and propose trades: a side, a price, a stop, a target and the reason.
2. **The council** votes. Each voter reads one aspect of the moment: the daily trend, the tape, the order book's last seconds, the funding crowd, the conditions, the statistics. The risk manager votes too.
3. **Vetoes** stop a trade outright: the Guardian (conditions), the Risk manager (limits) and the Forest (only when its statistics have earned trust).
4. **The risk manager** sizes the trade from its stop and the account's current value.
5. **Execution** times the entry (Micro), rests at the best price for a cheaper fill, takes the price or skips, and places an exchange-side stop.
6. **After**, trades are managed to their exits, written to the journal, sent to your phone, and learned from by the forest. Trades the council refused are followed anyway in the shadow book, so the forest also learns what refusing cost or saved.

@@fig swarm.jpg | The Command Center: the swarm's state on one screen. Proposers' inputs flow in on the left, results flow out on the right, and the gauges show the parts at work.

## The ground rules

:::list The swarm's non-negotiables
- One position per coin, and at most `maxOpen` (2) in all.
- Every trade has a stop before it is opened, and in live mode an exchange-side stop too.
- Exits are never delayed: only entries wait for timing.
- The swarm never deploys a strategy, arms live trading or moves money by itself.
- Every decision is written in plain English: the votes, the size, the entry, the exit.
- Paper and live share every code path except the exchange call itself.
:::

# Spec sheets · the proposers

:::spec Auctioneer · intraday Auction Market Theory
**Job:** proposes trades from the intraday auction: value-area edges, initial-balance breakouts and the 80 % rule back into the prior session's value.

**Inputs:** the coin's trades and book (per-coin feed); a session volume profile built from them.

**Method:** an AMT engine in its intraday style (`electron/amt/engine.mjs`). *Value* is a volume profile with its POC and 70 % value area. *Balance* is price rotating inside value; a *probe* leaves value; *acceptance* is time spent beyond the edge; *rejection* is a quick return inside. Order flow (aggressor delta, volume intensity, book imbalance) must agree before any setup fires.

**Research:** Steidlmayer; Dalton; intraday momentum and reversal both documented in crypto (Wen, Bouri, Xu and Zhao, 2022).

**Output:** a proposal with the setup's name and its levels, for example "initial-balance breakout at 98,320".

**Manages its own trades** (break-even, trails, its own judgement of whether the auction still supports the trade).

**Failure modes:** a thin, choppy session gives false probes. The Guardian's spread and volatility checks and the council's Tape vote filter most of them.
:::

:::spec Trend · hourly breakouts with the daily trend
**Job:** trades hourly Donchian breakouts in the direction of the daily trend.

**Inputs:** daily closes (the trend), hourly candles (the breakout), ATR.

**Rules:** the daily trend is the vote of three look-backs (20, 60 and 120 days: up if the close is above the close that many days ago). It enters on a 20-hour Donchian breakout in that direction. The stop is 2 ATR and the target 4 ATR. It moves to break-even at +1 R, trails at 2 ATR from +2 R, and holds at most 72 hours.

**Research:** time-series momentum (Moskowitz, Ooi and Pedersen, 2012; Liu and Tsyvinski, 2021; Hurst, Ooi and Pedersen, 2017).

**Also votes** for or against every other proposer's trade, as the voice of the daily trend.
:::

@@code electron/cswarm/agents.mjs | export const TREND_AGENT_DEFAULTS | 1

:::spec Lab · strategies deployed from the Strategy Lab
**Job:** runs each deployed Lab strategy on its own timeframe's closed candles and proposes when its rules fire.

**Inputs:** the coin's candles of each deployed timeframe (at least eight days of them, 32 for learned rules; on Hyperliquid, older 1-minute candles joined from Binance); bitcoin's candles and funding when the rules read them.

**Authority:** each deployment chooses who decides. Under **council**, the strategy proposes and the council votes and can block it. Under **as tested**, the strategy trades as it was tested: the council's votes are advice on the record, and only Guardian and Risk can stop it. Micro still times the entry (chapter 8).

**Sizing:** a strategy's own tested sizing (a volatility target or VaR budget) may only ask for *less*; on probation it trades at ¼ size.

**Output:** a proposal carrying the strategy's id, its tested statistics, its own holding time and stop.

**Failure modes:** a strategy that has stopped working is caught by the health checks and, if clearly worse than tested, paused automatically (Book 06).
:::

# Spec sheets · the voters

:::spec Tape · the last seconds of aggressive flow
**Reads:** the delta ratio of recent trades (aggressive buying minus selling, over the total) and the book's imbalance.

**Votes:** *for* (weight 1) when flow with the trade is at least 0.15; *against* (weight 1) at −0.25 or worse; otherwise *abstain*.
:::

:::spec Micro · microstructure timing (version 2.1)
**Reads:** the last seconds of the order book, the tape and the forced orders, per coin:

| Measure | Meaning |
|---|---|
| Book pressure | size waiting near the price on each side, −1…+1 (top 5 levels) |
| Microprice | the mid weighted by the opposite side's size (a heavy bid pulls it up), in bps from the mid |
| Flow | aggressive buying minus selling over the last 10 seconds, −1…+1 |
| Burst | that window's volume against its usual pace (3× counts as a burst) |
| Liquidations | forced orders in the last minute: a cascade still running, or just ended |
| Absorption | heavy aggressive selling that did not move the price |

**Votes against** (weight 1): a liquidation cascade against the trade still running; a burst of aggressive flow against it that moved the price; the book leaning against it with the microprice too.

**Votes for** (weight 0.5): a cascade against it that has just ended (they overshoot, then snap back); absorption; the book behind it with the microprice and flow agreeing.

**Never vetoes.** For "as tested" strategies its vote is advice; its timing still applies (chapter 8).
:::

@@code electron/cswarm/micro.mjs | export function microVote( | 20

:::spec Crowd · who pays to hold
**Reads:** the funding rate on Hyperliquid.

**Votes:** *against* (weight 1) when our side pays more than 0.5 bps an hour (about 44 % a year); *for* (weight 0.5) when the other side is crowded and we are paid to hold. Research: He, Manela, Ross and von Wachter (2022) on perpetuals.
:::

:::spec Guardian · conditions (a safety bot)
**Reads:** the spread and one-minute volatility.

**Vetoes** with the spread wider than 8 bps (too thin to trade) or one-minute moves above 80 bps (a volatility spike; stops would not hold). Otherwise it clears, and it never adds weight to a trade. It also watches every feed, and its gauge shows how many are live.
:::

:::spec Forest · the statistics
**Reads:** a candidate's features: the setup, the stop distance, flow, book, funding, volatility, the agent's own record.

**Thinks:** a decision forest gives the odds of four outcomes, each with a payoff in R: stopped out (−1 R), flat (0), a win (+1.1 R), a big win (+2.6 R). Until it has its own data it leans on a **prior** drawn from the research. The learned forest takes over as trades close: trust = n ÷ (n + 40).

**Votes:** a *veto* when the expected R after costs is below −0.05 *and* trust is at least 30 %; *against* when the expectation is negative; *for* when it is at least +0.15 R; *abstain* in between. Its weight is 0.5 + trust.

**Learns from** every closed trade *and* every refused one (the shadow book follows refused trades to their exits).
:::

@@code electron/cswarm/brain.mjs | export function oddsR( | 10

:::spec Risk · limits and size (a safety bot)
**Votes** *for* (weight 1) with the size it would use, or **vetoes** when a limit is reached: the daily loss limit, a losing streak's pause, the account floor, the maximum open positions, or a trade that cannot be sized (under the exchange's minimum without risking more than 2 %). Chapter 6 is its full spec.
:::

# The council

## The vote

@@code electron/cswarm/brain.mjs | export const CCOUNCIL_DEFAULTS | 15

:::formula The decision
score = Σ weights of *for* votes − Σ weights of *against* votes
**trade** when no veto and score ≥ minScore (2)
:::

| Voter | For | Against | Veto |
|---|---|---|---|
| Proposer | +1.5 | — | — |
| Trend (daily) | +1 | −1 | — |
| Tape | +1 | −1 | — |
| Micro | +0.5 | −1 | never |
| Crowd | +0.5 | −1 | — |
| Guardian | 0 (clears) | — | spread > 8 bps, 1-min vol > 80 bps |
| Forest | +(0.5 + trust) | −(0.5 + trust) | expected R < −0.05 and trust ≥ 30 % |
| Risk | +1 | — | any limit |

## Worked example

Auctioneer proposes a long on ETH. The daily trend is up (+1). Flow is +0.2 (+1). Micro sees the book leaning against it (−1). Funding is neutral (0). Conditions are fine. The forest expects +0.2 R with trust 0.3 (+0.8). Risk is fine (+1).

score = 1.5 + 1 + 1 − 1 + 0.8 + 1 = **4.3**, so the trade goes ahead. The log says: *"Council: TRADE — 6 for, 1 against (score 4.3)"*.

:::exercise 4.1
Same trade, but the Crowd votes against (longs pay 60 % a year) and the forest abstains. Does it trade?
:::

:::answer
score = 1.5 + 1 + 1 − 1 − 1 + 0 + 1 = 2.5 ≥ 2, so yes, narrowly. Had the daily trend also been against, the score would be 0.5, and no.
:::

## Two kinds of authority

@@code electron/cswarm/brain.mjs | // a strategy deployed "as tested" | 9

:::adr Why "as tested" exists
**Chosen:** a deployed strategy can trade as it was tested, with the council's opinions recorded but not binding. Only the safety bots can stop it.

**Why:** a strategy proven on years of data and on fresh data was proven *without* the council. Letting opinion bots that never took part in that proof veto its trades changes the strategy into a different, untested one. The record keeps both honest: every signal the council would have blocked is followed to its exits, so you can see whether the council would have saved or cost you money on that strategy.
:::

# The forest and the shadow book

## Learning from every trade, taken or not

A trading system that only learns from the trades it took learns a biased lesson: it never finds out what happened to the trades it refused. The **shadow book** follows every refused trade to its stop, target or time limit as if it had been taken. Both real and shadow outcomes train the forest. It learns which refusals saved money and which cost it.

## Trust, earned slowly

| Closed trades n | Trust n ÷ (n + 40) | The forest's say |
|---|---|---|
| 0 | 0 % | The prior from the research only |
| 20 | 33 % | The veto now counts (≥ 30 %) |
| 40 | 50 % | Half prior, half learned |
| 160 | 80 % | Mostly its own data |

The forest is a random forest of CART classification trees (Gini splits, bootstrap samples, a random few features at each split). Out-of-bag accuracy is shown on its gauge, so you can see whether it is learning anything.

# The risk manager

## The spec

@@code electron/cswarm/risk.mjs | export const RISK_DEFAULTS = { | 28

## Sizing from the stop

The size follows from the risk, never the other way round:

:::formula
risk % = clamp(1 % × multipliers, 0.25 %, 2 %)
risk $ = account value now × risk %
quantity = risk $ ÷ |entry − stop|
then capped: per coin ≤ 3× the account; all positions ≤ 3× the account
:::

The multipliers, applied in turn:

| Multiplier | When | Effect |
|---|---|---|
| Edge (Kelly) | after 20 closed trades | ¼ of the Kelly bet from the record, between 0.5× and 1.5× |
| Drawdown | 10 % / 20 % under the high | ¾ size / ½ size |
| Strategy's own sizing | a Lab strategy asks for less in this volatility | down to 0.5× (never more) |
| Probation | a newly deployed strategy | ¼ size until its live trades match its test |
| Odds | forest expects ≥ +0.3 R / below 0 | +15 % / −25 % |

@@code electron/cswarm/risk.mjs | export function sizeTrade( | 30

## Staying alive

| Rule | Default | Means |
|---|---|---|
| Daily loss limit | 5 % | No new trades for the rest of the day once the day is down 5 % |
| Losing streak | 3 losses | A pause of 60 minutes |
| Account floor | 70 % of the start | Stops trading below it |
| Profit lock | at 1.25× the start | The floor rises to 80 % of the account's high: profits are locked in |
| Exchange minimum | $10 | A smaller trade is rounded up only while its stop loses ≤ 2 % of the account; otherwise it is skipped |

:::why Compounding, safely
Fixed-fractional sizing (a share of what the account is worth *now*) makes wins grow the next trade and losses shrink it. Kelly (1956) gives the growth-optimal share; Thorp, and MacLean and Ziemba, show that a fraction of Kelly keeps most of the growth for far less risk of ruin. The swarm uses a quarter, and only once there are 20 trades to estimate it from.
:::

# Execution

## The entry pipeline

<svg class="dia" viewBox="0 0 760 120" xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif">
<rect width="760" height="120" rx="12" fill="#0d1117"/>
<g font-size="11" fill="#e6edf3">
<rect x="14" y="30" width="135" height="60" rx="7" fill="#161b22" stroke="#3ddc97"/><text x="24" y="54" font-weight="700" fill="#3ddc97">1 Timing hold</text><text x="24" y="72">Micro: bad moment?</text>
<rect x="164" y="30" width="135" height="60" rx="7" fill="#161b22" stroke="#3ddc97"/><text x="174" y="54" font-weight="700" fill="#3ddc97">2 Entry plan</text><text x="174" y="72">rest or take now?</text>
<rect x="314" y="30" width="135" height="60" rx="7" fill="#161b22" stroke="#3ddc97"/><text x="324" y="54" font-weight="700" fill="#3ddc97">3 Rest at the bid</text><text x="324" y="72">post-only, 5 s</text>
<rect x="464" y="30" width="135" height="60" rx="7" fill="#161b22" stroke="#3ddc97"/><text x="474" y="54" font-weight="700" fill="#3ddc97">4 Chase or skip</text><text x="474" y="72">moved ≤ 5 bps? take</text>
<rect x="614" y="30" width="132" height="60" rx="7" fill="#161b22" stroke="#3ddc97"/><text x="624" y="54" font-weight="700" fill="#3ddc97">5 Exchange stop</text><text x="624" y="72">½ R beyond the stop</text>
</g></svg>

### 1. The timing hold (Micro)

When Micro says the moment is bad (a cascade against the trade, a burst the other way, the book leaning against it), the entry waits for that to clear, checking once a second, for up to 30 seconds. This applies to **every** trade, strategies deployed "as tested" included: the trade still happens, only the moment changes. It is skipped only if the setup breaks while it waits: the stop or the target is reached, or the price runs more than a quarter of the way to the stop away. A held trade that runs a little away is still taken, because runaways are often the winners.

@@code electron/cswarm/cswarm.mjs | async timingHold(cs, pos) { | 30

### 2–4. Smarter entries: maker first

A market order pays the taker fee (4.5 bps) plus slippage (about 2 bps). An order resting at the best bid that gets filled pays the maker fee (1.5 bps) and no slippage: about **5 bps cheaper per entry**. The swarm rests first, unless the book and the tape are pushing hard its way (book pressure ≥ 0.4, microprice with it, flow ≥ 0.3), when a resting order would be left behind and it takes the price at once.

@@code electron/cswarm/micro.mjs | export function entryStyle( | 8

Not filled within 5 seconds, the resting order is cancelled. If the price has moved no more than 5 bps, the swarm takes the price. Further away, it skips the trade, because chasing would cost more than the edge. A partial fill too small to keep (under the exchange minimum) is closed again with a reduce-only market order, and the entry is skipped.

In **paper** mode a resting order is filled only if trades print *through* its price while it waits (the queue ahead of it is cleared), never just because the price touched it.

@@code electron/cswarm/cswarm.mjs | async liveMaker(pos, plan) { | 23

### 5. The exchange-side stop

In live mode, every position gets a **stop-market, reduce-only** order on the exchange, half a risk unit beyond the swarm's own stop. If the app crashes, the laptop sleeps or the internet drops, the position is still protected. The swarm's own stop normally closes the trade first. The exchange's is the disaster stop.

@@code electron/cswarm/cswarm.mjs | // the exchange-side disaster stop | 8

:::pitfall Live execution traps, all met for real
- **Market orders without a price limit.** Hyperliquid fills market orders as aggressive limits. Entries are allowed at most 2 % from the price; closes and stops keep 5 %, so they always fill.
- **Fees assumed rather than read.** Use the exchange's reported fee when it gives one (`feeReal`), and say which numbers were measured.
- **The swarm's own arithmetic taken as the result.** An order's reply is not the trade. After every live entry and exit, read the account's fills back (`fetchMyTrades`) and settle the trade from them, matched by order id: the real average prices, the real fees, the real P&L (`settle.mjs`). When the fills cannot be matched, keep the estimate and say so.
- **Contracts versus coins.** Some calls take contracts, some coins. Keep both (`qty` and `amount`) on the position.
- **A clock out of step.** Signed requests carry a timestamp. A drifted Windows clock breaks every private call, so sign with the exchange's time (`electron/clock.mjs`).
:::

# Managing open trades

- **The proposer manages its own trade:** the AMT engine by its auction logic; the Trend agent by break-even at +1 R and a 2 ATR trail from +2 R; a Lab strategy by its own tested exits (stop, target in R, trail, time limit, opposite signal), through the same code the backtest used.
- **The live exchange stop follows** the swarm's stop when it moves (break-even, trail), so the disaster stop is never further away than it needs to be.
- **Three phone messages per trade**, each with a chart: the setup (what, where, why, what it can make, the council's votes), the management decisions since, and the result in green or red with the reasoning (Book 06).

# The order-flow bots

Beside the swarm, the terminal runs **order-flow bots** on any CCXT exchange, one market each, started by hand. They share the AMT engine with the Auctioneer and add two more brains.

| Bot style | Reads | Setups |
|---|---|---|
| **AMT scalp** | rolling value area, delta, book imbalance | fade (rejected probe back to POC), breakout (accepted move with strong delta), re-entry (80 % rule) |
| **Order-flow hybrid** | tape, footprint, book, liquidity map | absorption at a wall or level (trade the reversal once aggressors fade), stacked-imbalance continuation, sweep and reclaim of a liquidity pool |
| **Adaptive** | every trigger above, through a confluence score | entries need agreement: delta, volume, order-flow and queue imbalance, trend or rotation (Kaufman efficiency ratio), price against value, how the setup has done lately |

The adaptive brain's stop goes **beyond the structure and beyond the noise**: a stop inside the normal one-minute range is hit by noise, and one narrower than a few round-trip fees lets fees eat the edge. The stop is widened to clear both and the size shrinks to keep the same money at risk. Once in a trade, it decides second by second whether the trade is still working, and explains every decision.

:::spec The trainer · walk-forward search
The bots' settings are searched on recorded trades in a worker thread. Every candidate replays the whole series (the engine is causal, so later data never leaks into earlier decisions), but candidates are **ranked on the earlier training part only**. The best few are judged on the later unseen part, and a result is offered only when it also grew the balance there, after fees.
:::

# Gauges and the screen

The Command Center shows the swarm at a glance. Since version 2.1, **only the parts at work have a gauge**:

| Gauge | Shown when | Shows |
|---|---|---|
| Guardian | always | feeds live / coins |
| Auctioneer, Trend | the agent is switched on | win rate, or coins warmed up |
| Lab · deploy | always (it is the deploy gate) | strategies deployed; click to deploy |
| Council | some trades are the council's to decide | share of proposals traded in the last hour |
| Micro · entries | maker entries or the timing hold are on | of the last 50 entries, how many got in cheaper (maker) or better after a hold |
| Forest | always (it also sizes "as tested" trades) | accuracy, or samples while learning |
| Optimizer, Exposure, Loss limit, Floor | always | risk per trade and drawdown; positions; today's loss; distance to the floor |

@@code src/command/CommandCenter.tsx | // what is at work: an agent switched off has no gauge | 4

# Building your own swarm: the order of work

:::list The swarm, built in thin slices
1. **One coin, one proposer, paper only.** The Trend agent on BTC with a fixed 1 % risk. See trades open and close on a paper book.
2. **The council with two voters.** Trend and Tape. Log every vote in words.
3. **The risk manager.** Sizing from the stop, the daily limit, the floor. Unit-test every rule.
4. **The Guardian.** Spread and volatility vetoes. Test it with a simulated spike.
5. **The forest with its prior.** Odds and expected R. Then the shadow book. Then learning.
6. **Lab strategies as proposers.** The same code path as their backtests.
7. **Micro and smarter entries.** Paper fills only through traded prices.
8. **Testnet, then live with the minimum.** Exchange stops, reduce-only closes, real fees.
9. **Phone cards and health checks** (Book 06).
:::

:::warn Before any real money
Read Book 05 (keys and safety) and Book 08 (the paper-first protocol). The swarm can lose money quickly with leverage, and a bug in sizing can lose it faster. Unit tests for every risk rule are not optional.
:::

Next: Book 05, *Fortress*.
