# Welcome to the build

<p class="lead">This bundle teaches you to build a professional crypto trading terminal on your own computer. It covers live order flow from a dozen exchanges, a quant lab that tests strategies honestly, a team of trading agents that votes on every trade, and a phone you can run it all from. Everything in it was learned building one real system: <b>Novus Ordo</b>.</p>

Novus Ordo is a Windows desktop terminal I designed and built. It started as a single order-flow chart. It ended up as roughly 127,000 lines of code: 60 panels, 59 command-line functions, 17 exchange connectors, a strategy library of 81 rules citing 104 research papers, an edge finder that breeds and tests strategies by itself, a "crypto swarm" that trades perpetual futures on Hyperliquid, and a Telegram bot to run it from my phone. It is covered by 700 automated tests and a set of real-app tests that drive the finished program like a person would.

These books are the full record of how it was built: the architecture, the code, the maths, the mistakes, and the fixes. Where the books show code, it is the real code. Every excerpt is read straight out of the working terminal's source when the PDF is built, so nothing is paraphrased or simplified to the point of being wrong.

@@fig swarm.jpg | The crypto swarm's Command Center: what the agents read flows in on the left, each coin is a sphere of particles, trades flow out on the right, and the gauges along the bottom show which parts are at work.

## What you will build

By the end of the bundle you will have built, or know exactly how to build, each of these layers:

| Layer | What it does | Book |
|---|---|---|
| The shell | A desktop app (Electron + React) with a locked vault, many windows over several screens, crash recovery and a visible start-up | 1, 5 |
| The data engine | Live trades, order books, liquidations and funding from Binance, Bybit, OKX, Coinbase, Kraken, Bitfinex, Bitget, Deribit and Hyperliquid, normalised into one model | 2 |
| The order-flow screens | DOM ladder, footprint chart, cumulative delta, liquidity heat map, volume profile, whale and liquidation tapes | 2 |
| The quant desk | Value at risk, GARCH volatility, regimes, Kelly sizing, pairs, seasonality, Monte Carlo, a neural network | 3 |
| The strategy lab | A backtester that never looks ahead, a library of 81 rules, statistics that discount luck, and an edge finder that breeds strategies by itself | 3 |
| The swarm | Trading agents, a voting council, a decision forest, a compounding risk manager, a microstructure timing agent and live execution with exchange-side stops | 4 |
| Security | An encrypted key vault, trade-only API wallets, read-only keys, a ledger lock, backups and a threat model | 5 |
| Command and control | Telegram trade cards, daily check-ins, warnings, a weekly report, strategy health checks and phone commands | 6 |
| Quality | 700 unit tests, real-app tests, soak tests for lag and memory, and a Windows release pipeline | 7 |
| Operations | Funding an exchange, connecting safely, paper trading first, going live and a daily routine | 8 |

:::why Why build your own?
Off-the-shelf terminals show you data. Building your own makes you understand it, and lets you wire your research straight into execution. The terminal you build will test an idea, prove or reject it on data it has never seen, deploy it with sensible risk, and report to your phone. No retail product does all of that. More importantly, you will know exactly what your system does and why, which is the only safe way to let software trade your money.
:::

## The books in this bundle

Each book has its own structure, chosen to suit what it teaches. Read them in order the first time. After that, each stands on its own as a reference.

| Book | Title | Structure | You will be able to… |
|---|---|---|---|
| 00 | Start Here | Map and roadmap | Plan your build and pick a learning path |
| 01 | The Blueprint | Chapters with decision records | Lay out the whole system: processes, folders, messages, state |
| 02 | The Data Engine | Step-by-step lessons with checkpoints | Stream and draw live market data from any exchange |
| 03 | The Quant Lab | Textbook with worked examples and exercises | Backtest honestly and tell an edge from luck |
| 04 | The Swarm | Field manual with spec sheets | Build agents that trade, vote, size and manage risk |
| 05 | Fortress | Threat model, checklists and post-mortems | Keep keys and money safe; survive crashes |
| 06 | Command & Control | Cookbook recipes | Run and monitor everything from Telegram |
| 07 | Ship It | Engineering lab notebook | Test, measure, speed up and package for Windows |
| 08 | The Operator's Playbook | Q&A, workflows and checklists | Fund, connect, paper-trade and go live safely |
| 09 | The Prompt Pack | Prompt cards | Build each part with an AI coding assistant |

# Before you start

## What you need to know

You do not need to be a professional developer, but you need to be comfortable with these basics, or willing to learn them as you go. The Prompt Pack (Book 09) is designed to carry you where you are not.

- **JavaScript or TypeScript**: functions, objects, `async`/`await`, modules. The whole system is written in it, front to back.
- **The command line**: running `npm install`, `npm run …`, and `git commit`.
- **Basic trading vocabulary**: bid, ask, spread, long, short, stop loss, leverage. The glossary in Book 08 covers the rest.
- **Secondary-school maths**: averages, percentages, standard deviation. Book 03 explains every formula it uses from first principles.

## What you need to have

| Item | Why | Notes |
|---|---|---|
| A computer with 8 GB of RAM or more | The terminal, its tests and the edge finder | 16 GB is comfortable. Windows, macOS or Linux all work for development |
| Node.js 22 | The language runtime | Node 22 has SQLite built in (`node:sqlite`), which the terminal uses for its database |
| Git and a GitHub account | Version control and automatic test runs | The free tier is enough |
| A code editor | Writing the code | VS Code, or any editor you like |
| An AI coding assistant (optional) | The Prompt Pack | Claude Code or any capable assistant |
| A Telegram account (optional) | Phone control | Free |
| A Hyperliquid account (optional) | Live trading | Only once everything works on paper |

:::warn Money comes last
You do not need any money on any exchange to build, test or run everything in this bundle. Public market data is free, paper trading is built in, and the edge finder works on downloaded history. Put real money in only after Book 08's paper-first protocol, and only an amount you can afford to lose.
:::

## The shape of the system

Keep this picture in mind while you read. Every book fills in one or more of its boxes.

<svg class="dia" viewBox="0 0 760 360" xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif">
<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#59626e"/></marker></defs>
<rect x="10" y="10" width="740" height="340" rx="14" fill="#0d1117"/>
<text x="30" y="40" fill="#8b949e" font-size="12" font-family="JetBrains Mono" letter-spacing="2">YOUR COMPUTER · ONE DESKTOP APP</text>
<rect x="30" y="55" width="330" height="270" rx="10" fill="#161b22" stroke="#30363d"/>
<text x="45" y="80" fill="#ffc23d" font-size="13" font-weight="700">Windows (renderers): React</text>
<g font-size="11.5" fill="#e6edf3"><rect x="45" y="92" width="145" height="40" rx="6" fill="#21262d"/><text x="55" y="116">Markets workspace</text>
<rect x="200" y="92" width="145" height="40" rx="6" fill="#21262d"/><text x="210" y="116">Quant desk</text>
<rect x="45" y="140" width="145" height="40" rx="6" fill="#21262d"/><text x="55" y="164">Strategy Lab screens</text>
<rect x="200" y="140" width="145" height="40" rx="6" fill="#21262d"/><text x="210" y="164">Command Center</text>
<rect x="45" y="188" width="300" height="40" rx="6" fill="#21262d"/><text x="55" y="212">Data engine: sockets → books, trades, footprint</text>
<rect x="45" y="236" width="300" height="40" rx="6" fill="#21262d"/><text x="55" y="260">Pop-out windows on any screen (each its own page)</text></g>
<text x="45" y="305" fill="#8b949e" font-size="10.5">Draws, listens to the mouse. Never holds a key.</text>
<rect x="400" y="55" width="330" height="270" rx="10" fill="#161b22" stroke="#30363d"/>
<text x="415" y="80" fill="#3ddc97" font-size="13" font-weight="700">Desktop process (main): Node</text>
<g font-size="11.5" fill="#e6edf3"><rect x="415" y="92" width="145" height="40" rx="6" fill="#21262d"/><text x="425" y="116">Key vault + SQLite</text>
<rect x="570" y="92" width="145" height="40" rx="6" fill="#21262d"/><text x="580" y="116">Exchange (CCXT)</text>
<rect x="415" y="140" width="145" height="40" rx="6" fill="#21262d"/><text x="425" y="164">Crypto swarm</text>
<rect x="570" y="140" width="145" height="40" rx="6" fill="#21262d"/><text x="580" y="164">Care + Telegram</text>
<rect x="415" y="188" width="300" height="40" rx="6" fill="#21262d"/><text x="425" y="212">Worker threads: Lab · edge finder · DB · training</text>
<rect x="415" y="236" width="300" height="40" rx="6" fill="#21262d"/><text x="425" y="260">Watchdogs: start-up, topmost, crash markers</text></g>
<text x="415" y="305" fill="#8b949e" font-size="10.5">Holds keys, places orders, never draws.</text>
<line x1="362" y1="150" x2="398" y2="150" stroke="#59626e" stroke-width="2" marker-end="url(#a)"/><line x1="398" y1="175" x2="362" y2="175" stroke="#59626e" stroke-width="2" marker-end="url(#a)"/>
<text x="366" y="200" fill="#8b949e" font-size="9.5">IPC</text>
</svg>

Two halves, and a hard line between them. The **windows** draw and listen; they hold nothing secret. The **desktop process** holds the keys, talks to exchanges, runs the swarm and the background engine, and hands slow work to **worker threads** so nothing freezes. Book 01 explains why that line is the most important design decision in the whole system.

# Your learning path

## Pick a path

Not everyone wants to build all of it. Pick the path that matches your goal. You can always come back for more.

| Path | Goal | Books, in order | Time, part-time |
|---|---|---|---|
| **The Viewer** | A fast order-flow terminal that shows the market better than anything you can buy | 01 → 02 → 07 | 3–5 weeks |
| **The Researcher** | The Viewer, plus a lab that tests strategies honestly | 01 → 02 → 03 → 07 | 6–9 weeks |
| **The Autotrader** | The whole system: research to live execution, run from your phone | 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 | 10–16 weeks |
| **The Operator** | You will run a terminal someone else built (or one from the prompts) | 05 → 06 → 08 | 1–2 weeks |

## A 12-week roadmap

This is the Autotrader path as a week-by-week plan. Each milestone ends with something running that you can see and test. Never move on with a red test.

| Week | Milestone | You can see… |
|---|---|---|
| 1 | Shell and vault (Book 01, Book 05 chapter 2) | A desktop window that opens behind a lock screen, with an encrypted place for keys |
| 2 | One exchange, live (Book 02 lessons 1–4) | A live price and trade tape from Binance, reconnecting by itself when the network drops |
| 3 | Order book and depth (Book 02 lessons 5–7) | A DOM ladder and a depth chart, kept exact by snapshots and deltas |
| 4 | Order flow (Book 02 lessons 8–11) | A footprint chart, cumulative delta and a liquidity heat map at 60 frames a second |
| 5 | More venues and the layout (Book 02 lessons 12–14, Book 01 chapter 5) | Several exchanges side by side in dockable, poppable panels |
| 6 | The backtester (Book 03 chapters 1–3) | A strategy tested on years of candles, entering only at the next candle |
| 7 | Honest statistics (Book 03 chapters 4–5) | A verdict on each strategy: edge, promising or luck |
| 8 | The edge finder (Book 03 chapters 6–8) | Strategies bred and tested by themselves in a worker thread, the survivors ranked |
| 9 | The swarm on paper (Book 04 chapters 1–5) | Agents proposing, the council voting, trades on a paper account |
| 10 | Risk and execution (Book 04 chapters 6–9, Book 05) | Compounding position sizes, daily loss limits and exchange-side stops; a testnet order |
| 11 | Phone control (Book 06) | Trade cards with charts on Telegram, check-ins, warnings, /pause and /stop |
| 12 | Ship and operate (Books 07 and 08) | A Windows build that passes its soak test, then two weeks of paper trading |

:::tip Work in thin slices
Each week, get the smallest end-to-end version working before polishing anything. One exchange, one chart, one strategy, one agent. A thin working slice teaches you more than a beautiful half-built layer, and it gives your tests something real to hold.
:::

# How to use this bundle

## Reading the code excerpts

Excerpts look like this. The file and its line numbers are in the header, so you can find the same code in your own project once you have built it:

@@code electron/cswarm/risk.mjs | // The crypto swarm's risk manager | 13

The code is JavaScript (`.mjs`, run by Node in the desktop process) and TypeScript (`.ts`/`.tsx`, compiled for the windows). Comments in the real code are written in plain English, explaining why, not just what. Keep that habit: six months from now you will be grateful.

## The boxes

The books use boxes so you can skim. Their kinds:

| Box | Means |
|---|---|
| **Decision record** | A design choice: what was chosen, why, and what was rejected |
| **Goal / Build it / Checkpoint** | A lesson's aim, the steps, and how to prove it works |
| **Pitfalls** | Mistakes that were actually made, so you do not repeat them |
| **Spec sheet** | One component, fully specified: inputs, outputs, rules and failure modes |
| **Incident** | A real failure, how it was found and how it was fixed |
| **Exercise / Answer** | Practice, with a worked answer |
| **Prompt** | Text to paste into an AI coding assistant |
| **Warning** | Something that can cost money or keys |

## Building with an AI assistant

Most of Novus Ordo was built in conversation with an AI coding assistant, and the method matters more than the tool. Book 09 has the prompts. The method is:

1. **Describe outcomes, not code.** "The order book must stay exact even when a WebSocket message is lost" gets a better design than "write an order book class".
2. **Demand tests with every change.** Ask for the test first, then the code. A change without a test is a guess.
3. **Run the real app.** Unit tests prove the parts; the real-app tests (Book 07) prove the whole. Ask the assistant to drive the real app and show you a screenshot.
4. **Measure before you optimise.** "It feels slow" becomes "the main process stalled 157 ms": a number you can fix and re-check.
5. **Keep secrets out of the chat.** Never paste a private key or an API secret into any chat, AI or human. Book 05 explains why, with a real near-miss.

# The house rules

These are the principles the whole system was built on. Most were learned the hard way. They appear again and again in the books. Learn them now and every later chapter will make more sense.

1. **Nothing looks ahead.** Every indicator at a candle uses only that candle and the ones before it. A signal at a candle's close is traded at the next candle's open. A backtest that peeks at the future is worse than no backtest: it lies with confidence.
2. **Every strategy is curve-fitted until it proves otherwise.** Strategies are chosen on one stretch of history and judged on another they never saw, against random strategies, shuffled trades and the number of ideas tried.
3. **Costs are counted, then counted again.** Fees, slippage and funding are in every test. On 1- and 5-minute candles slippage is charged double. A survivor must also survive doubled costs.
4. **Keys never reach the window.** The desktop process holds every secret. Trading keys can trade but never withdraw. The main wallet's key is refused outright.
5. **Paper first, small next, then decide.** The software never moves money on its own initiative. Deploying a strategy, arming live trading and funding an account are always the owner's decisions.
6. **Every failure is visible.** A feed that drops, a message that does not arrive, a start-up that hangs, a strategy that stops working: each is shown on screen and sent to your phone in plain words.
7. **Nothing freezes.** Heavy maths runs on worker threads. Hidden panels pause. The app is measured under load for 15 minutes before every release.
8. **Plain English everywhere.** Every decision the system makes is explained in words a person can follow, from a council vote to a Telegram warning.
9. **Tests decide, not feelings.** A change is done when its tests pass and the real app has been seen working, not when it looks right.

:::field What this looked like in practice
On the day the "Micro" timing agent was added, a stress test fed it 500 trades a second. It averaged 35 µs a trade: fine on a quiet day, wasteful in a frantic one, and in the part of the app that keeps the screen moving. The cause was a list being shifted along by one for every expired trade. A bookmark replaced the shifting, and the cost fell to 0.65 µs. The swarm's whole feed went from 2.6 % to 0.1 % of a processor core. Nobody would have noticed the slowness until it mattered. Measuring found it in a minute. Book 07 has the full case file.
:::

# The real build log

To show what building this looks like week to week, here are the last releases of Novus Ordo, in the order they shipped. Every one of them is covered in the books.

| Version | What changed | Book |
|---|---|---|
| 1.4 | Any panel pops out into its own window; full screen and tiling to halves and quarters | 01, 07 |
| 1.5 | The heat map's tiles fill any shape (a squarified treemap) with 24, 48 or 96 tiles | 02 |
| 1.6 | Lag fix: heavy panel maths moved to a worker; hidden panels paused | 07 |
| 1.7 | Account-size fit: does a strategy's trade size clear Hyperliquid's $10 minimum? | 03, 04 |
| 1.8 | The launch hand-over fixed: a second copy waits for the first to answer | 05 |
| 1.9 | Telegram delivery made visible, with a plain-text fallback | 06 |
| 2.0 | Multi-screen safety, GPU crash recovery, stay awake, a visible self-healing start-up | 05, 07 |
| 2.1 | Smarter maker-first entries, the Micro timing agent (for "as tested" strategies too), gauges only for working parts, high-frequency 1- and 5-minute scalping rules and paces | 03, 04 |

:::note About the screenshots
The screenshots are of Novus Ordo itself, mostly running on its built-in market simulator so the pictures are full of data. Yours will look different, and should: the books teach you the engineering, not a theme to copy.
:::

## Legal, risk and support

- **Not advice.** This bundle teaches software engineering and trading research. It does not tell you what to trade or promise any return. Backtested results describe the past.
- **Your responsibility.** You are responsible for the software you build and the money you trade with it. Start on paper. Start small when you go live.
- **Exchange terms.** Use each exchange's API within its terms of service and rate limits, and follow the law where you live, including tax law. Book 06 shows a tax export for South Africa as a worked example.
- **Updates.** Buyers receive updated editions of the bundle through the store it was bought from.

Now turn to Book 01, *The Blueprint*, and lay the foundations.
