# How to use these prompts

<p class="lead">Most of Novus Ordo was built in conversation with an AI coding assistant. This pack holds the prompts that work: three one-shot master prompts that each start a complete build, follow-up prompts for every book, and fix-it prompts for when something goes wrong. Paste them into Claude Code or any capable coding assistant that can read and write files and run commands in your project.</p>

## Before you paste anything

1. **Open an empty project folder** (or your existing project) in the assistant, and make it a git repository. Commit after every working step.
2. **Paste one prompt at a time.** Let it finish, run the tests, look at the result, then go on.
3. **Fill in the brackets.** `[LIKE THIS]` marks a choice you make: a coin, an exchange, a number.
4. **Never paste a secret.** No API key, private key, seed phrase or bot token, ever, in any chat. Ask the assistant to build the Keys screen and type secrets there yourself. (Book 05, incident 5.)
5. **Insist on evidence.** Every prompt asks for tests and for the real app to be run. If the assistant says "done" without showing passing tests and what it saw, reply with the *Prove it* prompt (chapter 5).

## Why these prompts work

| Principle | In the prompts |
|---|---|
| Outcomes, not code | They say what must be true ("the order book stays exact after a lost message"), not how to type it |
| Constraints up front | Process boundaries, no look-ahead, keys never in the window: stated before any code exists |
| Thin slices | Each step ends with something running and tested |
| Tests first | Every prompt names the tests that prove it |
| Plain words | Every decision the software makes must be explained in a sentence a person can read |
| Measure | Performance prompts ask for numbers before and after |

# The three master prompts

Each is a complete one-shot brief. Paste it into a fresh project. The assistant will plan, build in slices, test, and report. Expect a long session: these are big builds. Afterwards, use the follow-up prompts in chapter 3 to deepen each part.

:::prompt Master prompt 1 · The Viewer: a professional order-flow terminal
You are building a desktop crypto order-flow terminal from an empty folder. Work in small, tested slices, commit after each, and report what you built, the tests that prove it, and a screenshot of the running app at the end of every slice.

**Stack:** Electron (latest stable) with a sandboxed, context-isolated renderer (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`) and a preload that exposes a narrow typed API on `window.app`. React + TypeScript built by Vite for the windows; plain modern JavaScript (ESM) for the main process, bundled with esbuild. Vitest for unit tests; Playwright's `_electron` to drive the real app. No native Node modules.

**Data model (write first, test first):** every trade is `{venue, price, qty (in BASE units), side (the AGGRESSOR's: buy = taker lifted the ask), time (exchange ms)}`; book updates are `{snapshot: boolean, bids: [price, qty][], asks, time}` with qty 0 deleting a level; liquidations carry the liquidated POSITION's side.

**Exchange layer:** a `ManagedSocket` with exponential back-off plus jitter (0.5 s doubling to 30 s, +0–250 ms), keepalive pings, stale-feed detection (reconnect if silent for 30 s) and re-subscription on every open. A `VenueAdapter` interface: `connect(symbol, handlers)`, `fetchKlines`, optional `pollStats` and `backfillTrades`. Implement Binance USDⓈ-M futures first: aggTrade (note: `m === true` means the SELLER was the aggressor), and the diff-depth book with snapshot-plus-buffered-deltas synchronisation, validating continuity (`pu === previous u`) and resyncing on any gap. Then [BYBIT / OKX / HYPERLIQUID], handling each venue's quirks (OKX sizes are contracts × contract value).

**A simulator venue:** a seeded random-walk market with a resting book that has walls, aggressive flow that consumes liquidity, liquidations and funding, so everything runs offline and tests see the same market every run.

**The hub:** one shared, reference-counted Feed per venue+symbol holding a columnar TradeStore (typed arrays, up to 2,000,000 trades, absolute indices and a generation counter so consumers process only new trades), an OrderBook (two Maps, lazily sorted, a version counter), and rings of liquidations, open interest and mid prices. Panels never open sockets.

**Panels (canvas for anything that moves, capped pixel budget, 30 fps idle, every frame for a moment after the mouse moves, zero work while hidden):** trade tape; DOM ladder (resting size, traded volume and delta per price); depth chart; footprint chart (time/tick/volume/range bars, bid × ask per price, diagonal imbalances at a 3:1 ratio, stacked zones of 3+); cumulative volume delta; volume profile with POC and 70 % value area; liquidity heat map recorded every 500 ms within ±4 % of mid, coloured against the 97th percentile; liquidations and big-print tapes collected from app start.

**Layout:** dockable, splittable tabs (flexlayout-react), workspaces on F1–F3, a command line of short function codes ("ETH FP" opens the footprint for ETH), and pop-out of any panel into its own window on any screen.

**Done means:** unit tests for the model, the book sync (including a gap), the trade store, imbalances and value area; a Playwright test that launches the app, opens each panel on the simulator and checks it draws; 60 fps with a footprint, heat map and DOM open on the simulator at high load; a screenshot.
:::

:::prompt Master prompt 2 · The Researcher: an honest strategy lab and edge finder
Add a Strategy Lab to this terminal. Its purpose is to tell real trading edges from luck. Work in tested slices and explain every statistical choice in a code comment.

**Rules that may never be broken:** every indicator at bar *i* uses bars 0…*i* only; a signal at a bar's close is traded at the NEXT bar's open; costs are always charged (default taker fee 4.5 bps + slippage 2 bps per side, funding per bar held; on candles under 6 minutes slippage is doubled); if a bar could hit both the stop and the target, the stop is assumed; a gap through the stop fills at the open.

**Library:** rules as data: `{id, family, papers[], rationale, grid, exit, compute(ctx, params) → Int8Array of −1/0/+1}`. Look-backs in HOURS converted to bars, so one rule runs on any candle size. Start with [time-series momentum, Donchian breakout, RSI(2) reversion, VWAP trend, opening range breakout], each citing its paper. Filters (trend, volatility regime, session, funding crowding) and exits (ATR stop, target in R, trailing stop, time limit, exit on opposite signal).

**Backtester:** one pass per bar in the order above; returns per-bar returns and trades with their R multiple.

**Statistics:** Sharpe (annualised by bars per year of the candles used), Sortino, CAGR, max drawdown, profit factor; Newey–West t-statistic; probabilistic and deflated Sharpe ratios; a random-entry null (same trade count and holding times); a trade-shuffle Monte Carlo (1,000 orders); the probability of backtest overfitting by combinatorially symmetric cross-validation; Benjamini–Hochberg at a 10 % false-discovery rate across everything tried.

**Edge finder (a worker thread; the UI must never freeze):** breed strategies from the library's blocks per pace [1m, 5m, 15m, 1h, 4h]; fitness = Sharpe on the first 70 % of history, marked down for complexity, for one half carrying it, for few coins; selection, crossover, mutation and a niche archive. Cut off the most recent 15 % of history as a VAULT before anything is bred. Gauntlet: profitable on the unseen 30 % and at least half as good as training; profitable in 2 of 3 thirds, on half the coins, without its best 5 % of trades; profitable at double costs; beats 75 of 100 random bots; settings nudged one step each way: at least half still profitable; survives 1,000 shuffles; profitable in the vault; significant after Benjamini–Hochberg. Then forward-test survivors on new candles: incubating → proving (8+ trades in profit) → proven (25+ trades, Sharpe ≥ 0.75, kept while ≥ 0.5) or faded. Keep memory bounded (a cache budget) and send a heartbeat so a hang can be told from long work.

**Done means:** unit tests proving no rule looks ahead (cutting off the future does not change the past); a known-random strategy fails the gauntlet; a planted real edge passes; the edge finder runs 15 minutes in the real app with the UI responsive and memory level; a screenshot of the top five per pace.
:::

:::prompt Master prompt 3 · The Autotrader: a trading swarm with risk, execution and phone control
Add an autonomous trading swarm for [Hyperliquid perpetuals] to this terminal, running in the Electron MAIN process. Paper and live must share every code path except the exchange call. Every decision must be logged as one plain-English sentence.

**Safety first (build and test before anything trades):** an encrypted key vault (Electron `safeStorage`, AES-256-GCM fallback); secrets never sent to the renderer (masked previews only); the Hyperliquid key must be an API (agent) wallet: refuse a key whose address equals the main account's, and check the agent is approved and not expired; order building as pure functions with an Allow-trading switch, a per-order notional cap, a rate limit and a price-sanity check; reduce-only for every close.

**Agents:** proposers ([a trend agent: hourly Donchian breakouts in the direction of a 20/60/120-day trend vote; stop 2 ATR, target 4 ATR, break-even at +1 R, 2 ATR trail from +2 R]; strategies deployed from the lab, running the SAME signal and exit code as their backtests). Voters: the daily trend (±1), the tape (aggressive-flow delta ±1), a microstructure agent (book pressure, microprice, flow bursts, liquidation cascades, absorption: against −1, for +0.5, never a veto), the funding crowd (−1/+0.5), a Guardian (vetoes spreads > 8 bps or 1-minute moves > 80 bps), a decision forest with a research prior (trust n/(n+40), vetoes only when trusted and expecting < −0.05 R), and the risk manager. Trade when no veto and the weighted score ≥ 2. A deployment can be "as tested", where only Guardian and Risk can stop it. Follow refused trades in a shadow book and train the forest on both.

**Risk manager:** size from the stop: 1 % of the account's CURRENT value at the stop, ¼ Kelly from the record after 20 trades (0.5×–1.5×), ¾ size at 10 % drawdown and ½ at 20 %, probation ¼ size for new deployments; leverage caps per coin and in total; max 2 open; daily loss limit 5 %; a 60-minute pause after 3 losses; an account floor at 70 % of the start that rises to 80 % of the high once the account is 1.25× its start; the exchange's minimum order respected without risking over 2 %.

**Execution:** a timing hold when the microstructure agent reads bad timing (wait up to 30 s; skip only if the stop or target is reached or the price runs over a quarter of the way to the stop); rest a post-only limit at the best bid/offer for 5 s; if not filled, take the price if it moved ≤ 5 bps, else skip; in paper, fill a resting order only when trades print through its price; place an exchange-side stop-market reduce-only order half a risk unit beyond the swarm's stop.

**Phone (Telegram):** a bot token from the vault; only the owner's chat is answered; HTML cards with a plain-text fallback; three messages per trade with a chart image; /positions, /pause, /resume, /stop and /startswarm (the last two need a one-time confirmation button that expires in 10 minutes); a background loop once a minute for the daily check-in, warnings and all-clears, and a weekly report; a delivery record shown on screen.

**Done means:** a unit test for every risk rule and every council vote; paper trading for a simulated day with injected clock and sleep; a stress test at 300 trades/s × 8 coins showing the swarm's feed handling under 5 % of one core; a testnet order with its exchange stop visible; Telegram delivery shown as arrived.
:::

# Follow-up prompts, book by book

## Book 01 · The Blueprint

:::prompt The bridge
Design the IPC between the windows and the main process. Every channel goes through one wrapper that refuses all but a short public list while the app is locked, waits for lazily loaded services, returns `{ok, value}` or `{ok, error}`, and strips query strings (signatures) from error messages. Generate the preload's typed API from the channel list. Add a unit test that a locked app refuses a private channel.
:::

:::prompt Single instance and a visible start-up
Make the app start visibly and heal itself: a single-instance lock; a second copy waits up to 5 s for the running copy to write a "my window is showing" acknowledgement file, then offers to close a stuck copy; a splash window that names each start-up step; every step logged with its time; a watchdog worker thread that writes "STALL — the main thread has not answered for N s, during: <step>" into the log while the app is frozen; and a next start that runs without the GPU if the last one never showed its window. Test it with an environment variable that freezes start-up.
:::

## Book 02 · The Data Engine

:::prompt Another exchange
Add [VENUE] as a new VenueAdapter. Read its public WebSocket documentation for trades, order book and liquidations. Normalise to base units and exchange time; get the aggressor side right (show me how you verified it); keep the book exact with its sequence numbers, resyncing on any gap. Add unit tests with recorded sample messages, including a gap. Show it running beside Binance in the composite order book.
:::

:::prompt The liquidity heat map
Build a liquidity heat map panel: record book snapshots every 500 ms within ±4 % of mid onto a price grid as interleaved Float32Arrays (bounded to two hours), draw them on a canvas with a 256-entry colour ramp scaled to the 97th percentile, overlay trades as circles sized by notional, and let a popped-out copy start from the main window's recording. Measure memory after two hours on the simulator at high load.
:::

## Book 03 · The Quant Lab

:::prompt Prove it does not look ahead
Write a property test for every rule in the library: compute the signal on the full history and on the history cut at a random bar; every value before the cut must be identical. Run it on 1-minute, 1-hour and daily candles. Fix any rule that fails and tell me what it was peeking at.
:::

:::prompt A new research-backed rule
Add a rule based on [PAPER OR IDEA]. Give it a rationale (why it should work economically), cite the source honestly (practitioner methods labelled as such), a small parameter grid from the source, suggested exits, and the paces it suits. Add a no-look-ahead test, a test that it trades on synthetic data, and run it through the edge finder for 15 minutes. Tell me how it did after costs, not before.
:::

:::prompt Account fit
For each strategy, compute the distribution of stop distances (as a share of entry) of its unseen-data trades, and show what share of its trades an account of [SIZE] could place given a $10 minimum order, a 1 % risk per trade, and rounding up to the minimum only while the loss at the stop stays within 2 % of the account.
:::

## Book 04 · The Swarm

:::prompt A new voter
Add a council voter that reads [WHAT IT READS]. It returns `{stance: for|against|abstain, weight, why}` with a one-sentence reason a person can follow. It may not veto. Add unit tests for each stance, and a test showing it can tip a borderline trade but never block a strategy deployed "as tested".
:::

:::prompt Execution audit
Read the live execution path end to end and list every way a position could end up unprotected, double-sized or opposite to what was intended (partial fills, cancelled-but-filled orders, contracts versus coins, a crash between entry and stop). For each, write a failing test first, then fix it.
:::

## Book 05 · Fortress

:::prompt Security review
Review this repository as an attacker would. Check: anything key-shaped committed (search the whole history); secrets reaching the renderer; IPC channels that take paths or URLs; error messages or logs that could carry signatures; withdrawal permissions; the lock's hash (recommend scrypt or Argon2 if it is fast); Telegram commands answered from any chat. Report each finding with its severity and a fix, and fix the critical ones with tests.
:::

:::prompt A watchdog for any freeze
Add a worker-thread watchdog for [THE RISKY FEATURE]: the main thread counts a SharedArrayBuffer heartbeat each second; when it stops for N seconds while the feature is active, the watchdog undoes the feature from outside the frozen app and writes to the log. Test the decision logic as a pure function with an injected clock.
:::

## Book 06 · Command & Control

:::prompt The weekly report
Write the weekly report as a pure function of a snapshot (journal rows, account, strategies' health, the edge finder's progress). Use the card helpers: a headline, sections, a 32-character-wide table, the fine print folded away. Test the exact wording for a winning week, a losing week and an empty week. Send a test to my chat and show me that the delivery record says it arrived.
:::

:::prompt Deploy from the phone
When a ready team or a star appears, send an offer with three buttons (deploy with the council deciding, deploy as tested, not now). callback_data at most 64 bytes; only my chat; each offer works once and lapses after three days; re-check that it is still proven at the moment of the tap; remove the buttons once tapped; reply with what happened.
:::

## Book 07 · Ship It

:::prompt Stress test before you trust it
Write a stress script for [COMPONENT]: feed it [N] events a second for [M] minutes through its real code, and report the average and worst cost per event, the event-loop lag, memory before and after, and any errors. Set pass bars before running. If it fails, find the cause by measurement, fix it, and show the numbers before and after.
:::

:::prompt The soak test
Write a Playwright soak test for the desktop app: launch it with a busy layout on the simulator, start the background work, sample every minute for 15 minutes the main process's worst event-loop lateness, the page's long tasks, both heaps and the work done; then minimise for 3 minutes and time the first frame after restoring. Fail on a main-process stall ≥ 250 ms, a page stall ≥ 400 ms, or memory growth beyond 1.6× + 40 MB.
:::

:::prompt Release
Prepare release [VERSION]: bump the version everywhere it is used; run the type check, all unit tests, the real-app tests and the soak test on the built files; build the Windows package; verify the package contains strings from this release's changes; zip it inside one top-level folder with a START HERE.txt (close running copies, where to keep it, what is new in plain words, where the log is); check the zip; search the package and the repository for secrets. Report every result.
:::

# Fix-it prompts

## When something goes wrong

:::prompt Prove it
Before we go on: show me the exact commands you ran, their output (the test counts and any failures), and what you saw in the running app (a screenshot or the log lines). If anything was not run, say so plainly and run it now.
:::

:::prompt It is slow
The app feels slow when [WHAT YOU DO]. Do not guess. Measure first: the main process's event-loop lag, the page's long tasks and frame rate, and CPU per component, while reproducing it. Find the single biggest cost, fix that one thing, and show the same measurements before and after.
:::

:::prompt It does not start
The app does not open on [MACHINE]. Here is the log: [PASTE THE LOG, NOT KEYS]. Find the last step it reached, explain the likely cause in plain words, and make the start-up survive it: visible, logged and self-healing next time.
:::

:::prompt A test is flaky
The test [NAME] fails sometimes. Run it alone ten times and in the full suite three times; tell me the pass rates. If it is timing, remove the timing assumption (inject the clock) rather than adding waits. Never skip or delete the test.
:::

:::prompt Explain this decision
The swarm did [WHAT IT DID] at [TIME]. Read the live feed, the journal and the log around it and explain, in plain words, each vote, the size and the entry. If anything it did was not what its rules say, find out why and show me.
:::

## Prompts for your own upgrades

:::prompt An idea worth testing
I have an idea: [IDEA]. Before writing any code, tell me how it could be tested honestly with what this terminal already has: the data needed, the null to beat, the costs, the number of tries to count, and what result would make you say it does not work. Then build the smallest version and run it.
:::

:::prompt Make it plain English
Go through every message the software shows me (panels, logs, Telegram) for [AREA]. Rewrite any that a non-programmer would not understand: what happened, the numbers with units, what it means, what to do. Keep the tests' expected wording in step.
:::

You now have every book of the bundle. Build in thin slices, test everything, measure before you optimise, and trade on paper first.
