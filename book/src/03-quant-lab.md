# The four ways a backtest lies

<p class="lead">A backtest is an experiment on the past. Done carelessly, it is the most convincing way ever invented to lose money: the numbers look scientific and the strategy is fiction. This textbook builds a lab that refuses to lie, then an edge finder that searches thousands of strategies without fooling itself. Each chapter gives the theory, the formulas, the real code, a worked example, and exercises with answers.</p>

## The four lies

| Lie | What happens | The defence in this lab |
|---|---|---|
| **Looking ahead** | A rule uses information it could not have had at the time (today's close to trade today's open) | Every series at bar *i* uses bars 0…*i* only; signals at a close are traded at the **next** open |
| **Free trading** | Fees, slippage and funding are left out, and a strategy that trades often looks brilliant | Every test charges taker fees, slippage both ways and funding; fast paces pay double slippage; survivors must survive doubled costs |
| **Overfitting** | Settings are tuned until the past fits, and the fit is to noise | Selection on training data only; judgement on unseen data; settings nudged; shuffles; random-entry nulls |
| **Multiple testing** | Try 10,000 ideas and the luckiest looks like genius | Every idea tried is counted; the deflated Sharpe ratio and a false-discovery-rate bar rise with the number of tries |

:::why
Each lie alone can turn a losing strategy into a winning backtest. Together they almost guarantee it. The rest of this book is the machinery against them, and the reason the edge finder's "proven" badge means something.
:::

## How to read this textbook

- **Formula** boxes give the maths in plain notation, with every symbol explained.
- **Code** excerpts are the real implementation.
- **Worked examples** run the numbers by hand.
- **Exercises** end each chapter; answers follow immediately so you can check yourself.

# Candles, series and time

## The no-look-ahead contract

Every indicator in the lab is a `Float64Array` exactly as long as the candles. It is `NaN` until it has enough history, and value *i* uses candles 0…*i* only:

@@code src/lab/series.ts | // The Strategy Lab's arithmetic on candles | 4

Two habits keep the contract:

1. **Rolling windows end at i.** A 20-bar average at *i* averages bars *i−19*…*i*, never *i+1*.
2. **Normalise with yesterday's numbers.** When a rule divides by a volatility, it uses the volatility at *i−1* (`sd[i - 1]`), so the candle being measured is not inside its own yardstick.

## Hours, not bars

Rules are written in hours and converted to bars, so the same rule runs on 1-minute, 1-hour or daily candles:

:::formula
H(hours) = max(2, round(hours ÷ tfH))     where tfH is the candle length in hours
:::

A 24-hour look-back is 24 bars on hourly candles, 96 on 15-minute, 288 on 5-minute and 1,440 on 1-minute candles.

## The paces

A **pace** (in the code, a *style*) sets the candles, the history, the look-back, the holding time and the stop width, so every other choice works at the same speed:

| Pace | Candles | History | Look-back L | Hold at most | Stop (ATR) |
|---|---|---|---|---|---|
| Scalping 1 m | 1 minute | 30 days | 15 | 30 min | 1.5 |
| Scalping 5 m | 5 minutes | 4 months | 12 | 1 hour | 1.5 |
| Scalping 15 m | 15 minutes | 6 months | 3 | 2 hours | 1.5 |
| Intraday 15 m | 15 minutes | 1 year | 8 | 12 hours | 2 |
| Scalping | 1 hour | 1 year | 12 | 6 hours | 1.5 |
| Intraday | 1 hour | 2 years | 24 | 1 day | 2 |
| Swing | 4 hours | 3 years | 72 | 4 days | 2.5 |
| One-week | 4 hours | 3 years | 168 | 1 week | 3 |
| Position | 1 day | 5 years | 720 | 60 days | 3 |
| Long-term hold | 1 day | 6 years | 2,160 | 1 year | 4 |

@@code src/lab/flow.ts | export const STYLES: Style[] = [ | 4

:::exercise 2.1
A rule looks back 168 hours. How many bars is that on 5-minute candles, and why might it never warm up on a live account that keeps 3,000 candles?
:::

:::answer
168 ÷ (1/12) = 2,016 bars, which fits in 3,000. On 1-minute candles it is 10,080 bars, which does not, so the rule would never warm up and never fire. That is exactly the bug found while adding the 1-minute pace: the live swarm now keeps eight days of candles (and joins older ones from Binance where Hyperliquid keeps only 5,000). See chapter 9.
:::

# Rules, filters and exits

## The parts of a strategy

The library splits every published strategy into parts the lab can mix:

- **Signals** say long (+1), short (−1) or nothing (0) at each bar's close.
- **Filters** allow longs or shorts at a bar: trend, volatility regime, trend strength, volume, session, funding crowding.
- **Exits**: an ATR stop, an optional target in R, a trailing stop, a time limit, and whether an opposite signal closes the trade.

@@code src/lab/library.ts | export interface SignalDef { | 18

A signal carries its **papers** (the research it comes from), its **rationale** (the economic story of why it should work), its **grid** (the settings worth trying, from the papers) and its own suggested **exits**. The lab shows all of it beside every result, because a strategy without a reason to work is a pattern, and patterns in noise are free.

## The library in numbers

| Family | Examples | Count |
|---|---|---|
| Trend following | time-series momentum, MA crossover, Kalman trend, Supertrend, 17-indicator vote, EMA pullback | 11 |
| Breakouts | Donchian, Bollinger, pivots, volume breaks, squeeze | 7 |
| Buy the dip / sell the rip | z-score, RSI(2), Ornstein–Uhlenbeck, fade a stretched candle, VWAP bands | 6 |
| Intraday structure | VWAP trend, opening range, US-open range, noise-band momentum | 4 |
| ICT and Candle Range Theory | CRT sweeps, fair value gaps, Silver Bullet, Judas swing, London and New York breakouts, order and breaker blocks, OTE, SMT | 23 |
| Smart Money Concepts | break of structure, change of character, inducement, supply and demand | 5 |
| Wyckoff and volume | spring and upthrust, sign of strength, last point of support, climax, effort without result | 5 |
| Price action | inside bars, engulfing, pin bars, NR4/NR7, round numbers | 7 |
| Timing and seasons | end-of-day momentum, late-evening hours, Monday effect | 3 |
| Against bitcoin | pairs, bitcoin leads, relative strength | 3 |
| Order flow (high frequency) | bulk-volume order-flow pressure, quarter-hour opening flow | 2 |
| Funding (carry) | get paid funding | 1 |
| AI (machine learning) | neural network, random forest, linear forecast, next-candle forecast | 4 |

In total there are 81 strategy options from 68 core rules, 18 filters, 31 market models, 5 forecasts, 5 risk rules and 5 take-profit styles, citing 104 papers.

:::note Practitioner methods are labelled as such
ICT, Smart Money Concepts and Candle Range Theory are practitioner teachings, not peer-reviewed research. The library includes them because traders use them, cites them honestly as unverified, and lets the tests decide. Several do survive on some coins and paces; many do not.
:::

## The bot builder

A strategy is a chain of blocks, each holding one or more picks:

```
style → strategies → market models → forecasts & AI decision maker
      → risk management → rules → backtest → deploy
```

Two or more strategies are joined by **all** (every one must agree), **majority**, **any**, **then** (a setup, then a trigger within a window), or **switch** (trend rules in a trending regime, reversion rules in a ranging one). `checkFlow` reads the picks as they are made and says which **clash** (they fight each other), **overlap** (they say the same thing) or **pair well** (they add to each other), from what each pick does.

@@fig bb-3-clash.jpg | The bot builder flags a clash the moment two picks fight: here a trend rule and a reversion rule joined by "all".

# The backtester

## One bar at a time, in order

The backtester walks forward bar by bar. At each bar, in this order:

1. **Enter at this bar's open** on the previous bar's *new* signal (an onset: the signal just switched on).
2. **The stop, then the target, inside the bar.** If both could have been hit, the stop is assumed first, because the pessimistic order is the honest one. A gap through the stop fills at the open, not at the stop.
3. **At the close:** the time limit, an opposite signal, the trailing stop.

@@code src/lab/backtest.ts | // 1) enter at this bar's open on the previous bar's new signal | 16

@@code src/lab/backtest.ts | // 2) the stop, then the target, inside the bar | 14

## Costs

:::formula
cost per side = fee + slippage = 4.5 bps + 2 bps = 6.5 bps     (Hyperliquid base tier, taker)
round trip = 2 × 6.5 = 13 bps of the position's value
funding = the sum of the funding rate over every bar held, signed by side
:::

@@code src/lab/backtest.ts | export const COSTS: Costs | 1

On 1- and 5-minute candles slippage is doubled. Small, fast trades are where costs bite hardest, and an optimistic slippage number is the easiest way to manufacture a scalping edge:

@@code src/lab/backtest.ts | export const costsFor | 1

:::field Measured costs replace assumed ones
Once you trade live, the terminal measures real slippage (the gap between the price a decision was made at and the fill) and real fees from your own trades. The lab then tests with those numbers, but never cheaper than its own assumption. A few lucky fills must not make every future test rosier.
:::

## Worked example: one trade

A long signal fires at the close of bar 99. Bar 100 opens at 2,000.00. ATR at bar 99 is 12. The stop is 1.5 ATR.

- Entry = 2,000 × (1 + 0.0002) = 2,000.40 (slippage paid on the way in).
- Risk = 1.5 × 12 = 18, so the stop is 2,000.40 − 18 = 1,982.40.
- Bar 103 trades down to 1,980. The stop is hit. Its open was 1,990, above the stop, so the fill is the stop: 1,982.40 × (1 − 0.0002) = 1,982.00.
- Gross = (1,982.00 − 2,000.40) ÷ 2,000.40 = −0.92 %.
- Net = −0.92 % − 2 × 0.065 % (the per-side cost: fee 4.5 bps + slippage 2 bps) = −1.05 %, which is about **−1.17 R**. That is worse than −1 R: the costs make the loss bigger than the stop alone suggests.

:::note Slippage counted twice, on purpose or not, on the safe side
Look closely and you will see the code charges slippage in the fill price *and* again in the per-side cost. That over-charges slightly, by about 2 bps a side. It errs the safe way: a strategy that survives it has room to spare. If you prefer exact accounting, charge slippage in one place only, but never in neither.
:::

:::exercise 4.1
Same trade, but bar 103 *opens* at 1,975 (a gap down). What is the fill?
:::

:::answer
A gap through the stop fills at the open, not the stop: min(1,982.40, 1,975) = 1,975, less slippage = 1,974.61. The loss is about −1.36 % before fees. Backtests that fill gaps at the stop understate losses on exactly the days that hurt most.
:::

# Measuring a strategy

## The scorecard

| Measure | Formula | Read it as |
|---|---|---|
| Return | ∏(1 + rₜ) − 1 | What it made |
| CAGR | (1 + R)^(1/years) − 1 | Per year, compounded |
| Sharpe | mean(r) ÷ sd(r) × √(bars per year) | Return per unit of risk, per year |
| Sortino | mean(r) ÷ downside sd × √(bars per year) | Only bad volatility counts |
| Max drawdown | the largest fall from a peak | The pain you must sit through |
| Win rate | wins ÷ trades | Means little without the payoff |
| Profit factor | gross profit ÷ gross loss | Above 1.3 after costs is respectable |
| Average R | mean of each trade's return ÷ its risk | The edge per unit risked |
| Exposure | bars in a trade ÷ all bars | How much of the time money is at risk |

:::pitfall Annualising wrongly
The Sharpe ratio must be annualised with the number of bars per year of the candles **used for the returns**: 8,760 for hourly, 105,120 for 5-minute, 525,600 for 1-minute. Using daily's 365 for intraday returns understates it; using the trade count overstates it.
:::

# Is it luck?

This is the chapter that separates this lab from a backtesting toy. Each test asks the same question a different way: *how likely is a result this good if the strategy has no edge at all?*

## The t-statistic, done properly

Trading returns are autocorrelated: a trade held for ten bars makes ten correlated bar returns. The ordinary t-statistic treats them as independent and overstates confidence. The **Newey–West** t-statistic corrects for that:

@@code src/lab/stats.ts | export function nwT( | 14

Harvey, Liu and Zhu (2016) argue that after decades of data mining in finance, a new factor should clear **t > 3**, not the textbook 2.

## The probabilistic and deflated Sharpe ratios

A Sharpe ratio measured on a sample is uncertain, more so when returns are skewed or fat-tailed. The **probabilistic Sharpe ratio** (Bailey and López de Prado, 2012) is the probability that the true Sharpe exceeds a benchmark *SR₀*:

:::formula
PSR(SR₀) = Φ( (SR − SR₀) × √(n − 1) ÷ √(1 − γ₃·SR + (γ₄ − 1)/4 · SR²) )
   SR per-period Sharpe · n periods · γ₃ skewness · γ₄ kurtosis · Φ normal CDF
:::

@@code src/lab/stats.ts | export function psr( | 4

The **deflated Sharpe ratio** (2014) sets *SR₀* to the Sharpe that the *best of N* strategies would show by luck alone, given how spread out the N tried strategies' Sharpes were. Try more strategies, and the bar rises:

@@code src/lab/stats.ts | export function deflatedSharpe( | 3

## The random-entry null

Shuffle the entries: the same number of trades, held as long, entered at random times on the same coins, with the same costs. Do it 100 (the edge finder) or 500 (research runs) times. A real edge must beat at least 75 % of random bots. This kills strategies whose "edge" was just being in the market during a bull run.

## Shuffled trade order (Monte Carlo)

The same trades in a different order give a different equity path. Shuffle 1,000 times and read the distribution of drawdowns. A strategy whose unlucky orderings fall too far is thrown out: its tested drawdown was the lucky ordering.

## The probability of backtest overfitting

Combinatorially symmetric cross-validation (Bailey, Borwein, López de Prado and Zhu, 2017) splits time into blocks, picks the best strategy on half of them, and checks how it ranks on the other half, over every split. The share of splits where the in-sample winner ranks below the median out of sample is the **PBO**. The edge finder measures its own search this way, generation by generation, and shows the number.

## Many strategies at once: the false-discovery rate

When hundreds of strategies reach the unseen data, some will pass any fixed bar by luck. The **Benjamini–Hochberg** procedure sets the bar so that, of all strategies called significant, at most a chosen share are flukes. The edge finder uses 10 %:

:::formula
Sort the m p-values: p(1) ≤ p(2) ≤ … ≤ p(m).
Find the largest k with p(k) ≤ (k ÷ m) × 0.10.
Call the first k significant.
:::

Copies of the same kind of strategy are one idea, counted once.

:::exercise 6.1
Five strategies reach the unseen data with p-values 0.004, 0.02, 0.03, 0.2, 0.6. Which are significant at a 10 % false-discovery rate?
:::

:::answer
The thresholds are (k/5) × 0.10 = 0.02, 0.04, 0.06, 0.08, 0.10. Checking p(k) ≤ threshold: 0.004 ≤ 0.02 ✓, 0.02 ≤ 0.04 ✓, 0.03 ≤ 0.06 ✓, 0.2 > 0.08, 0.6 > 0.10. The largest k that passes is 3, so the first three are significant.
:::

# Research runs

A research run takes the library from published rules to a ranked shortlist with an honest verdict on each:

1. **Split** each coin's history: the first part trains and selects (in sample), and the last part is not looked at until the end (out of sample).
2. **The library as published:** every rule over its parameter grid, in sample, so the papers are compared on the same data.
3. **Mix and match:** the best rules combined with filters from other papers and different exits, giving hundreds of new strategies, still in sample.
4. **The finalists meet the unseen data.** Each is judged by its Sharpe there, the Newey–West t, the deflated Sharpe for every strategy tried, a random-entry null, a trade-shuffle Monte Carlo, a regression on buy-and-hold (is it more than market beta?), and for the group, the PBO.
5. **Meta-labelling** (López de Prado, 2018): a random forest learns which of a strategy's signals to skip. It is kept only if it helps out of sample.
6. **The top five**, each with a verdict: *an edge*, *promising*, or *no edge*.

The run happens in the lab's worker thread, reporting progress, so the terminal never freezes.

@@fig research.jpg | A research run's result: the top five, each with its tests and a plain verdict.

# The edge finder

## What it is

The edge finder is a strategy farm that runs by itself while the terminal is open, on its own worker thread. It breeds strategies from the bot builder's blocks, puts every one through a gauntlet of tests, forward-tests the survivors on candles that arrive after they were found, and keeps a top five per pace. It treats every strategy as curve-fitted until it proves otherwise.

@@fig farm.jpg | The edge finder: the gauntlet's funnel, the top five per pace, the team, and what the search has learned.

## Breeding

- **Islands:** each pace has its own population and its own top five, bred side by side.
- **Fitness** is the Sharpe ratio on the first 70 % of the history, marked down when one half of the training years carried it, when few coins did, or when the strategy needs many blocks (simpler is better).
- **Selection, crossover, mutation, merging:** the best breed the next generation, and fresh random bots keep arriving.
- **Niches:** the best of every *kind* of bot is kept in an archive, so the search does not collapse onto one idea.
- **Block learning:** the farm learns which blocks have been working and draws them more often, but never only them.

## The vault

Before anything is bred, the most recent **15 %** of each timeframe's history is cut off: the vault. No choice the farm makes can lean on it. A bot that passes the gauntlet is tested on the vault once, giving a fresh-data result the moment it is found. Its forward test then carries on into the candles that arrive. As new candles come in, the vault moves forward with them.

@@code src/lab/farm.ts | export const VAULT = 0.15; | 1

## The gauntlet: ten steps

| # | Step | The test |
|---|---|---|
| 1 | Bred and trained | Every bot tried, scored on the first 70 % |
| 2 | Good enough in training | A training score of 0.7 or more |
| 3 | Held up on the unseen 30 % | Makes money there, and at least half as well as in training |
| 4 | Not one lucky stretch, coin or trade | In profit in 2 of 3 thirds of the unseen stretch, on at least half its coins, and without its best 5 % of trades |
| 5 | Survived double costs | Still in profit at twice the fees and slippage |
| 6 | Beat 75 of 100 random bots | Same trades and holding times, random entries |
| 7 | Survived its settings nudged | Every setting one step each way: at least half of those versions still make money on the unseen data |
| 8 | Survived 1,000 shuffles | The unlucky trade orders do not fall too far |
| 9 | Made money in the vault | Its first fresh-data result |
| 10 | Significant after every kind tried | Passes the Benjamini–Hochberg bar at a 10 % false-discovery rate |

:::adr The unseen data is a gate, never a score
**Chosen:** selection happens on the training years only. The unseen 30 % is a gate a bot passes or fails, and it is never used to rank or breed.

**Why:** the moment you breed for unseen-data performance, it is no longer unseen; you have trained on it with extra steps. Many "walk-forward optimisers" make this mistake.
:::

## The incubation ladder

Survivors are forward-tested and climb a ladder:

| Rung | Means |
|---|---|
| **New** | Just passed the gauntlet; no candles have arrived since |
| **Incubating** | Fewer than 8 fresh-data trades, or not in profit yet |
| **Proving** | 8 or more fresh-data trades, in profit |
| **Proven** | 25 or more fresh-data trades, in profit, Sharpe ≥ 0.75 (and at least 40 % of its tested Sharpe) |
| **Faded** | Lost over 10+ trades, or fell twice as far as in testing (and at least 12 %) |

@@code src/lab/farm.ts | export function ladderOf( | 15

:::adr Hysteresis on "proven"
**Chosen:** proven is **earned** at a Sharpe of 0.75 and **kept** while it stays above 0.5 (or a quarter of its tested Sharpe).

**Why:** without the gap, one trade nudging a Sharpe from 0.76 to 0.74 took the badge away and the next gave it back. Phone alerts flickered. With two bars, only a real slide loses it.
:::

## Proven edges, stars and teams

- **A proven edge** passes two separate tests it was never fitted to: significant on the unseen data (or **confirmed** on coins it never saw, in profit on at least two of three, at the same 10 % false-discovery rate), *and* proven on fresh data.
- **A star** is a proven strategy making over 200 % a year when scaled until its worst drop would have been 15 % (at most 5×). The scaling is shown plainly, because a bigger return comes with bigger losses.
- **The team** is the set of proven survivors that fit together best as one portfolio: little correlated, weighted by risk. Only teams of proven edges are offered to deploy, from the screen or from your phone (Book 06).

## Keeping a farm healthy for hours

- **Memory:** the worked-out series that rules reuse are kept to about 320 MB (they grew without end and ran laptops short of memory), with at most 8 coins at once.
- **Heartbeat:** every backtest and model fit beats a shared counter, so the desktop process can tell a long piece of work from a hang without the thread stopping to send messages.
- **Revival:** a worker that stops answering is restarted with its population restored, after a back-off.

# From test to trade

## Same code, tested and live

A deployed strategy runs the **very same** signal and exit code live as in its backtest (`src/lab/live.ts`). The swarm reads its signal on the latest closed candles and manages its open trade by its own exit rules. What was tested is what trades.

## Keeping a deployed strategy warm

A strategy's indicators need history before they say anything. The swarm keeps at least eight days of candles per deployed timeframe (32 for strategies that use the AI feature table, whose 30-day volatility needs it), up to 12,000 candles:

@@code electron/cswarm/cswarm.mjs | export const labBarsFor | 1

## Does it fit the account?

The edge finder's returns are percentages, the same on R500 as on R5 million. What is not the same is the exchange's smallest order: Hyperliquid takes nothing under $10. The swarm sizes a trade from its stop (about 1 % of the account lost at the stop). A trade that comes out under $10 is rounded up to the minimum, but only while the loss at its stop stays within 2 % of the account; otherwise it is skipped. So on a small account, wide-stop strategies cannot be placed. The lab works out, for each strategy, what share of its trades a given account can place:

@@code src/lab/accountFit.ts | /** Hyperliquid's smallest order | 14

## Probation, health and the re-tuner

| Mechanism | What it does |
|---|---|
| **Probation** | A newly deployed strategy trades at ¼ size until its live trades (paper or real) show it doing what its test said |
| **Health** | Its live trades are compared with its test every 30 minutes: *too early*, *on track*, *behind*, *stopped* or *quiet*, with evidence |
| **Automatic pause** | One clearly worse than tested (more than bad luck explains) is paused, and you are asked on the phone to resume or retire it |
| **Re-tuner** | Monthly: each setting is tried at its neighbours on recent history; the **centre of a stable area** is chosen, never the single best peak; offered only if it also beats the current settings on the newest 15 %, which neither version was chosen on |

# The quant desk

The quant desk's models feed the lab as filters, sizing rules and features. Each is summarised here with its formula and use.

| Model | Formula or idea | Used for |
|---|---|---|
| **GARCH(1,1)** | hₜ = ω + α·εₜ₋₁² + β·hₜ₋₁, fitted by maximum likelihood with variance targeting; GJR adds an asymmetry term; Student-t errors for fat tails | Volatility forecasts, stops in σ, value at risk, a filter |
| **Value at risk** | Historical, normal, Cornish–Fisher, GARCH and filtered historical simulation; backtested with Kupiec (count) and Christoffersen (independence) | Risk panel, sizing |
| **Volatility targeting** | exposure = target vol ÷ forecast vol, capped; range estimators (Parkinson, Garman–Klass, Rogers–Satchell, Yang–Zhang) | Sizing rules |
| **Kalman trend** | A local-linear-trend filter; its slope's t-statistic | Trend rule and filter |
| **Ornstein–Uhlenbeck** | Rolling mean-reversion fit: s-score and half-life | Reversion rule |
| **Regimes** | Variance ratio (Lo–MacKinlay), Hurst R/S, a two-state hidden Markov model (Hamilton) | Trend vs range switch |
| **Kelly** | f* = μ ÷ σ² for a continuous bet; p − q/b for a binary one; use a fraction | Sizing; the risk manager's edge sizing |
| **CAPM and the efficient frontier** | Beta, Jensen's alpha and its t; Markowitz with shrunk means | Portfolio panels |
| **Pairs** | Engle–Granger cointegration; hedge ratio; z of the spread | Pairs rule, bitcoin hedge |
| **Seasonality** | Mean return by hour and weekday, with t-statistics | Session filters |
| **Neural network** | Two hidden layers, early stopping, judged on the last 30 % beside a random forest | AI rule, second opinion, trade filter |
| **Candle forecast** | Random forest odds of an up close; ridge regressions of the next high and low with GARCH among the inputs; permutation importance | Forecast panel; AI filter |

@@fig q-VAR.jpg | Value at risk by five methods, each backtested.

# High frequency, honestly

## The 1- and 5-minute paces

The two fastest paces were added in version 2.1. Both charge double slippage, act on a signal at the next candle, and go through the same ten-step gauntlet. The edge finder breeds them by default.

## Five rules built for minutes

| Rule | The research | The honest caveat |
|---|---|---|
| **Order-flow pressure** | Bulk volume classification (Easley, López de Prado and O'Hara, 2016): a candle's volume split into buys and sells by Φ(move ÷ usual move); order-flow imbalance drives short-horizon prices (Cont, Kukanov and Stoikov, 2014) | One test on crypto 1-minute flow found a simple rule did not survive costs |
| **Quarter-hour opening flow** | Kim and Hansen (2026): algorithms on the clock; the order imbalance at a quarter-hour's opening predicts the next 4–12 hours on Binance perpetuals | An independent rebuild found it "real pattern, no trade" after costs |
| **US-open range breakout** | Zarattini, Barbon and Aziz (2024): the 5-minute opening range at 9:30 New York was most profitable on US stocks, after costs | A replication on index CFDs found nothing left after costs |
| **VWAP band snap-back** | Short-term reversal in crypto is mostly pay for providing liquidity (Bianchi, Babiak and Dickerson, 2022) | The gross edge per trade is small; costs decide |
| **EMA pullback (9/21)** | Moving-average rules (Brock, Lakonishok and LeBaron, 1992) | A practitioner staple, unproven at minute speed |

@@code src/lab/library.ts | // the buy share of this candle's volume | 7

:::warn Faster is not richer
More trades means more fees. At 1-minute speed a round trip costs 17 bps (fee 4.5 + doubled slippage 4, each side), which must be beaten on every trade. Most fast ideas fail the gauntlet, which is the gauntlet doing its job. The ones that survive are worth more than any number of backtests that ignore costs.
:::

## Exercises

:::exercise 11.1
A 1-minute strategy averages +9 bps per trade before costs. Does it survive the lab's costs?
:::

:::answer
No. The round trip is 2 × (4.5 fee + 4 doubled slippage) = 17 bps, so it loses about 8 bps a trade. It needs at least 17 bps gross, and more to clear the doubled-cost step of the gauntlet (about 34 bps at twice the fees and slippage). This is why resting at the best price (a maker fill, 1.5 bps) matters so much at minute speed: Book 04, chapter 8.
:::

:::exercise 11.2
Why does the quarter-hour rule return nothing on 15-minute candles?
:::

:::answer
It reads the *first moments* of each quarter-hour. On 15-minute candles the first candle *is* the whole quarter-hour, so it cannot separate the opening flow from the rest. The rule declares `maxTfH: 1/12`, and the edge finder does not breed it on longer candles.
:::

:::exercise 11.3
Two strategies have Sharpe 1.4 on the unseen data. One came from 20 tries, the other from 20,000. Which deserves more trust, and which statistic captures it?
:::

:::answer
The one from 20 tries. The deflated Sharpe ratio raises its benchmark with the number of trials (the expected maximum Sharpe of N lucky strategies), so the same 1.4 deflates far more after 20,000 tries. The edge finder's false-discovery bar does the same across the whole population.
:::

Next: Book 04, *The Swarm*, where proven strategies meet live markets.
