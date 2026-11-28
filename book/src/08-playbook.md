# How to use the playbook

<p class="lead">The other books teach you to build the terminal. This one teaches you to run it: the questions every new operator asks, the workflows from your first day to a calm daily routine, the emergency procedures you hope never to need, and a glossary of every term in the bundle. It is written for the terminal described in this bundle, but almost all of it applies to any automated trading system.</p>

## The three rules of operation

1. **Paper first.** Every strategy, every change, every new version runs on paper before it touches money.
2. **Small next.** Go live with an amount you can lose without it changing your month, and the smallest sizes the exchange allows.
3. **Then decide, yourself.** The terminal recommends and reports. Deploying, arming live and adding money are always your decisions.

:::warn Risk, plainly
Leveraged perpetual futures can lose money quickly, including everything in the account. Backtests and paper results describe the past and the present. They do not promise the future. Nothing in this book is financial advice.
:::

# Questions operators ask

These are real questions, asked while running Novus Ordo for the first time, with the answers.

## Accounts and money

:::qa "What is my main wallet, and what is the API wallet?"
On Hyperliquid your account **is** a wallet. Its address is your **main account**: where your USDC sits, and what you paste as the "wallet address". Its private key can do anything, including withdraw, so it never goes into the terminal.

An **API wallet** (an "agent") is a second key you generate on hyperliquid.xyz (More → API → Generate, then Authorise). It can trade for your main account but **cannot withdraw**. Its private key is the one the terminal holds. If you signed up to Hyperliquid with an email login, you still have a main account address (shown in the app). Use that as the wallet address.
:::

:::qa "How do I get money onto Hyperliquid?"
Use **only the deposit routes shown on Hyperliquid's own Deposit screen**, and follow it exactly: the asset, the network and the minimum it states. Deposits below the stated minimum can be lost. Always send a **small test amount first**, wait for it to arrive, then send the rest. If you buy the USDC on an exchange, withdraw it to the network the Deposit screen names. If the exchange does not offer that network, withdraw to a wallet you control on a supported network, then deposit from that wallet through Hyperliquid's page.
:::

:::qa "My deposit is in Perps. Should I move it to Spot?"
No. Perpetual futures trade from the **Perps** balance, and that is the balance the swarm reads as the account value. Leave it there. Spot is only for buying coins outright.
:::

:::qa "How small can my account be?"
Hyperliquid takes no order under **$10**. The swarm risks about 1 % of the account at each trade's stop. A small account only fits strategies with **tight stops**: with $60, a 1 % risk is $0.60, which on a $10 order means a stop no further than 6 % away; wider stops are rounded up to the minimum only while the loss stays under 2 % of the account, and skipped otherwise. The edge finder shows each strategy's **account fit** for the size you enter. Deploy those that fit.
:::

## Connecting and arming

:::qa "Where do I arm live trading?"
1. Connections → Keys → **Hyperliquid**: the main account address and the API wallet's private key; tick **Allow trading**; press **Test key** (it checks that the key is not the main wallet's, that the agent is approved and not expired).
2. Crypto swarm → **Stop** the swarm if it is running (the mode cannot change while it runs).
3. Choose **Live** and pick the key (a key without "Allow trading" shows as read-only).
4. Press **Start**. The top shows **● LIVE**.

Testnet keys are labelled "testnet": use one first if you want to see live orders without real money.
:::

:::qa "Can I start the swarm from my phone?"
Yes. Send `/startswarm` to your bot and tap the confirmation. It starts in the mode it is set to (paper or live). `/stop` closes everything and stops, also after a tap. The app must be open on the computer: the bot *is* the app replying. See Book 06 for every command.
:::

## Strategies

:::qa "Which strategies should I deploy?"
Only **proven** ones (Book 03): significant on unseen data (or confirmed on coins they never saw) **and** 25+ profitable trades on fresh data with a Sharpe of at least 0.75. Prefer the **team** (proven, little correlated) over a single star. Check account fit. Deploy on paper first; every deployment starts on probation at ¼ size anyway.
:::

:::qa "'Council decides' or 'trade as tested'?"
**As tested** keeps the strategy exactly as it was proven: only the safety bots (Guardian, Risk) can stop a trade, and Micro still times the entry. **Council decides** lets the opinion bots veto its trades, which makes it a different, untested strategy, but the record shows whether the council saved or cost money on it. Start with *as tested* for proven strategies; look at the record after a month.
:::

:::qa "A strategy was paused automatically. What now?"
Its live trades were clearly worse than its test, more than bad luck usually explains. Open the card: it shows the live record against the test. **Resume** if you know why (a one-off event), or **Retire** it. Do not resume because you hope.
:::

## Running it

:::qa "The app does not open."
1. Task Manager (Ctrl + Shift + Esc): end every **Novus Ordo**, then open it again.
2. Watch the small "starting" window: it names the step it is on.
3. If it says it is stuck, the next start fixes itself (safe mode, or without the extras).
4. Still not opening: the log is at `%APPDATA%\Novus Ordo\logs\novus.log`. It names the step and the error.
:::

:::qa "The laptop went to sleep and the swarm stopped."
Stay awake is on while the app is open (the ☀ button, or Ctrl + Alt + A). A closed lid, a low battery or a Windows update can still put it to sleep. Your phone gets a "slept for …" message when it wakes. Open positions keep their exchange-side stops while it sleeps. Plug in, and set the lid to "do nothing" in Windows power settings if you leave it running.
:::

:::qa "How do I see what the swarm is doing?"
The Command Center (the live feed and the gauges), `/positions` on your phone, the three Telegram cards per trade, `/journal` on your phone (your P&L, win rate and trades as a picture, with buttons for the period, paper or live, and older trades), and the journal (JRNL) for every finished trade with its reasoning and costs.
:::

# Workflows

## Your first day

:::list Day one, on paper
1. Install, unlock with your ledger key, set a new ledger key you will remember.
2. Make a **backup** right away and store its password.
3. Connect **Telegram** (Book 06, recipe 1); send a test; check "arrived".
4. Start the **edge finder** with your coins and paces; enter your account size for the fit.
5. Start the **crypto swarm on paper** with its own agents.
6. Watch the Command Center for an hour. Read every council decision in the live feed until the voting makes sense to you.
7. Go to bed. Read the daily check-in on your phone in the morning.
:::

## The paper protocol (two weeks minimum)

:::list Before any real money
1. Deploy only **proven** strategies, on paper, *as tested*.
2. Run for **at least two weeks** and until each strategy has **8+ trades** (the health check's first verdict).
3. Each strategy's health must say **on track**, and its live win rate and average R must sit within its test's range.
4. The swarm's own measured costs (slippage, fees) must be no worse than the lab assumed.
5. No warnings left unexplained in the daily check-ins.
6. Write down, in one sentence, why you expect each strategy to keep working. If you cannot, do not go live with it.
:::

## Going live

:::list The first live month
1. Fund the account with an amount you can afford to lose entirely.
2. Arm live (Q&A above), with the **notional cap** and **daily loss limit** set for that amount.
3. Keep the risk per trade at the default 1 % (the risk manager moves it between 0.25 % and 2 %).
4. Check the exchange's open orders after the first trade: the **exchange-side stop** must be there.
5. Compare each live trade's fill with its paper twin for the first week.
6. Do not add money in the first month, whatever happens. Let the record build.
:::

## The daily routine (five minutes)

| When | Do |
|---|---|
| Morning | Read the daily check-in. Anything in "needs you"? |
| Any warning | Read it, open the terminal if it did not clear by itself |
| Evening | `/positions`. Anything open that should not be? |

## The weekly review (twenty minutes)

1. Read the weekly report card.
2. For each deployed strategy: health state, live versus test, the council's record (would it have helped?).
3. Look at the edge finder's new proven strategies and the team. Change deployments only with a reason you can write down.
4. Check the measured costs against the lab's assumption.
5. Make a backup.

## Monthly maintenance

Book 05's monthly checklist: rotate keys, review authorised API wallets, back up, read the log, review each strategy's health. Apply or keep the re-tuner's offers (Book 06, recipe 14).

# Emergencies

:::incident Flatten everything, now
1. **Phone:** `/stop`, then tap "Yes, close everything and stop". It closes every swarm trade at market and stops the swarm and the bots.
2. **No phone or no app:** open Hyperliquid's own website, close every position, cancel every order.
3. **Afterwards:** find out why before starting again. The journal, the log and the live feed say what happened.
:::

:::incident A key may be exposed
1. On Hyperliquid: **revoke the API wallet** (More → API). On an exchange: **delete the API key**.
2. If a **main** wallet key or seed phrase was exposed: move the funds to a **new** wallet now. A revoked agent does not protect a leaked main key.
3. Generate a new API wallet / key; enter it only in the terminal's Keys screen.
4. Check the account's history for trades or transfers you did not make.
:::

:::incident The app is down and a position is open
Positions in live mode carry an **exchange-side stop**, so the worst case is bounded even with the app closed. Open Hyperliquid's website to see the position and its stop order. Then start the terminal: the swarm restores the positions it recorded and manages them again. In live mode it also checks its record against Hyperliquid's positions at start and every 15 minutes, and tells you, in the feed and on your phone, about any position closed on the exchange, any it has no record of, or any size that differs. It never sends an order because of a difference. One case it puts right by itself: when Hyperliquid's own trade history proves a position was already closed there (its stop filled, or you closed it by hand), the swarm closes its *record* to match, at the exchange's real prices and fees. Everything else, you decide, on the exchange.
:::

:::incident A strategy is losing fast
`/pause` stops new trades (open ones are still managed). Look at the health card. If it is clearly broken, retire it from the screen; the pause stays until you resume.
:::

# Glossary

| Term | Meaning |
|---|---|
| **Absorption** | Heavy aggressive selling (or buying) that does not move the price: someone is soaking it up |
| **Adapter** | The code that translates one exchange's messages into the terminal's shared model |
| **Agent** | A part of the swarm with one job: proposing, voting or managing risk. Also Hyperliquid's word for an API wallet |
| **API wallet** | A Hyperliquid key that can trade for your account but never withdraw |
| **As tested** | A deployment where only the safety bots can stop a strategy's trades |
| **ATR** | Average true range: a candle's typical range, used for stops |
| **Backfill** | Fetching past trades so a chart opens with history |
| **bps** | Basis points: hundredths of a percent (10 bps = 0.1 %) |
| **Bulk volume classification** | Splitting a candle's volume into buys and sells from its standardised move |
| **Cascade** | A run of liquidations that push the price further, forcing more liquidations |
| **Council** | The voters that decide whether a proposed trade goes ahead |
| **CVD** | Cumulative volume delta: the running total of aggressive buying minus selling |
| **Deflated Sharpe** | A Sharpe ratio judged against what the best of all strategies tried would show by luck |
| **Delta** | Aggressive buy volume minus aggressive sell volume |
| **DOM** | Depth of market: the price ladder with resting orders and traded volume |
| **Drawdown** | The fall from a peak in the account's value |
| **Edge finder** | The farm that breeds and tests strategies by itself |
| **Exchange-side stop** | A stop order resting on the exchange, protecting a position even when the app is down |
| **Footprint** | A candle split by price into buy and sell volume |
| **Forest** | A random forest of decision trees that gives the odds of a trade's outcome |
| **Funding** | The periodic payment between longs and shorts on perpetual futures |
| **Gauntlet** | The edge finder's ten steps a strategy must survive |
| **GARCH** | A volatility model in which volatility clusters and reverts to a long-run level |
| **Guardian** | The safety bot that vetoes trades in thin or violent markets |
| **Hysteresis** | Different thresholds for earning and losing a state, so it does not flicker |
| **Imbalance** | In a footprint, one side's volume far exceeding the other's one tick away |
| **IPC** | Inter-process communication: messages between the windows and the desktop process |
| **Kelly** | The bet size that maximises long-run growth; the swarm uses a quarter of it |
| **Ledger key** | The number that unlocks the terminal |
| **Liquidation** | A position closed by the exchange because its margin ran out |
| **Maker / taker** | A maker's order rests in the book (cheaper fee); a taker's order takes the price |
| **Microprice** | The mid price weighted by the opposite side's size: where the next trade leans |
| **Paper** | Trading with simulated money on real prices |
| **Pace** | A trading speed (1-minute scalping … a year's hold): candles, history, hold and stop width |
| **Perpetual (perp)** | A futures contract with no expiry, kept near the spot price by funding |
| **POC / VAH / VAL** | Point of control, value-area high, value-area low: where the volume traded |
| **Post-only** | An order that is cancelled rather than allowed to take liquidity |
| **Probation** | A newly deployed strategy's first trades at ¼ size |
| **Proven** | 25+ profitable fresh-data trades with a Sharpe of at least 0.75, after passing the gauntlet |
| **R** | One unit of risk: what a trade loses at its stop |
| **Reduce-only** | An order that can only shrink a position, never open one |
| **Shadow book** | Trades the council refused, followed anyway to learn from |
| **Sharpe ratio** | Average return divided by its volatility, per year |
| **Slippage** | The gap between the price wanted and the price filled |
| **Soak test** | Running the app for a long time under load to find lag and memory growth |
| **Swarm** | The team of trading agents |
| **Vault** | The encrypted key store; also the most recent 15 % of history the edge finder keeps unseen |
| **Value area** | The price range holding 70 % of the session's volume |
| **Walk-forward** | Choosing settings on earlier data and judging them on later data |

That is the whole system, from building it to running it. If you are building it with an AI assistant, Book 09, *The Prompt Pack*, has the prompts.
