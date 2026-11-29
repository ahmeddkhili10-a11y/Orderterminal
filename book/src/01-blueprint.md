# The system at a glance

<p class="lead">Before a line of code, decide the shape. This book lays out the whole terminal: what runs where, how the parts talk, where data lives and how the app starts and stops. Every choice comes with a decision record: what was chosen, why, and what was turned down. Your needs may differ, and the records tell you when to choose differently.</p>

## The parts list

A professional crypto terminal is not one program but a dozen cooperating ones. Here is everything Novus Ordo contains, grouped by job. You will build each of them in the books that follow.

| Part | Job | Where it runs |
|---|---|---|
| **Shell** | Windows, menus, the lock screen, start-up, single copy, crash recovery | Desktop process |
| **Vault** | Encrypted API keys; the window only ever sees labels | Desktop process |
| **Database** | SQLite: settings, recorded trades, wallets, logs, bot trades | Desktop process + a worker |
| **Exchange services** | CCXT: candles, tickers, balances, orders, private streams | Desktop process |
| **Data engine** | Live WebSocket feeds: trades, books, liquidations, funding | Windows |
| **Panels** | 60 screens: charts, DOM, footprint, heat map, quant tools, lab screens | Windows |
| **Command line** | 59 function codes (`ASK SOL`, `ETH GP`, `FARM`) across three workspaces | Windows |
| **Strategy Lab** | Backtests, research runs, the edge finder | Worker threads |
| **Crypto swarm** | Agents, council, forest, risk manager, execution | Desktop process |
| **Order-flow bots** | Auction-market-theory and order-flow scalpers on any CCXT exchange | Desktop process |
| **Care** | Check-ins, warnings, strategy health, reports, Telegram | Desktop process |
| **Watchdogs** | Start-up watchdog, topmost watcher, crash markers | Their own threads |

## Two halves and a hard line

The most important idea in the whole design: **the windows draw; the desktop process acts.**

The windows (in Electron's language, *renderers*) are web pages. They are fast at drawing, great at layouts and terrible at keeping secrets, because a web page can be tricked into running code it should not. So they get no keys, no file system and no direct network access to anything private. They ask the desktop process through a narrow bridge, and the desktop process decides.

The desktop process (Electron's *main* process) is a Node program. It holds the vault, talks to exchanges with your keys, runs the swarm and the background engine, and owns the database. It never draws anything except the windows themselves.

:::adr Desktop app, not a website
**Chosen:** a desktop app built with Electron.

**Why:** a trading terminal needs things a browser forbids. It needs exchange APIs without CORS limits; keys kept outside any web page; a database that survives clearing the browser; worker threads that can run for hours; system tray, notifications, power control (stay awake) and several windows across several screens. A desktop app also keeps running the swarm while the screen is locked.

**Rejected:** *a website plus a server*, which needs a server you pay for and secure, with your keys on someone else's machine. *Tauri* is lighter, but its back end is Rust, which splits the codebase into two languages; one language end to end was worth Electron's size. *A native app* (C++, C#) has slower iteration and no web charting ecosystem.

**When to choose differently:** if you only want to view market data, a plain website is enough (Book 02's lessons run in a browser). If you are a Rust developer, Tauri is a fine shell for the same design.
:::

## The numbers behind it

| Measure | Value |
|---|---|
| Source code (excluding tests) | ~69,000 lines (~85,000 with tests) |
| Panels | 60 |
| Command-line functions | 59, in 3 workspaces (MARKETS, STRATEGY LAB, QUANT DESK) plus the swarm view |
| Bridge channels (window ↔ desktop) | 138 |
| Exchange connectors | 17 files: 9 native WebSocket adapters + CCXT for 100+ more |
| Strategy library | 81 strategy options from 68 core rules, 18 filters, 31 market models, 104 cited papers |
| Worker threads | 4 in the desktop process (lab, edge finder, database, training) + 1 per window for heavy maths |
| Automated tests | 700 unit tests in 68 files; 15 real-app test scripts |

# Choosing the stack

## The stack

| Layer | Choice | Version | Why |
|---|---|---|---|
| Language | TypeScript (windows), modern JavaScript (desktop) | TS 5.9 | One language everywhere; types where the shapes are complex |
| Shell | Electron | 44 | Chromium + Node in one app; mature packaging |
| Windows | React | 19 | Huge ecosystem; panels are just components |
| Bundler | Vite | 8 | Instant reloads; builds the windows |
| Desktop bundler | esbuild | 0.28 | Bundles the desktop process and each worker into single files |
| State | zustand | 5 | Tiny stores without boilerplate; works outside React too |
| Layout | flexlayout-react | 0.11 | Dockable, splittable, poppable tab layouts |
| Exchanges | CCXT | 4.5 | One API for 100+ exchanges: candles, orders, balances, private streams |
| 3D | three.js | 0.184 | The swarm core's WebGL view |
| Database | `node:sqlite` | Node 22 | Built into Node: no native modules to compile |
| Tests | Vitest + Playwright | 5 / 1.64 | Fast unit tests; real-app tests driving Electron |
| Packaging | electron-builder | 26 | Windows portable/zip/installer, macOS DMG, Linux AppImage |

Only two packages are runtime dependencies of the shipped app: **CCXT** and **three.js**. Everything else is bundled at build time or is a development tool. Fewer moving parts at runtime means fewer surprises on a user's machine.

:::adr No native modules
**Chosen:** Node's built-in `node:sqlite` for the database, Node's own `crypto` for ed25519 signing and AES-256-GCM, and a pure-JavaScript resource editor (`resedit`) to stamp the Windows icon.

**Why:** native modules (`better-sqlite3`, `sodium`, …) must be compiled for each Electron version and each operating system. They break on upgrades and need build tools on the developer's machine. Building Windows releases from Linux becomes painful. With none, `npm install` just works, and a Windows build is made on any machine.

**Rejected:** `better-sqlite3` (faster for some workloads, but native), `keytar` (native; Electron's own `safeStorage` does the job).
:::

:::adr CCXT and hand-written adapters, both
**Chosen:** hand-written WebSocket adapters for the venues the live screens use most (Binance, Bybit, OKX, Coinbase, Kraken, Bitfinex, Bitget, Deribit, Hyperliquid). CCXT for everything else: candles, balances, orders, private streams and the long tail of exchanges.

**Why:** the live screens need every trade and every book update with the least delay and full control over reconnection and gap detection; a thin adapter per venue gives that. CCXT is unbeatable for breadth and for the signed, rate-limited private calls that are easy to get subtly wrong.

**Rejected:** *CCXT only*, which is heavier per message and hides venue details the order-book code needs. *Adapters only*, which would mean re-implementing signing, rate limits and quirks for every exchange.
:::

:::adr Canvas, not DOM, for anything that moves
**Chosen:** every chart that updates many times a second (footprint, heat map, DOM ladder, tape, depth) draws on a `<canvas>`. Tables that change slowly stay as React components.

**Why:** a footprint chart can hold tens of thousands of cells. As DOM elements, every update triggers layout and style work across all of them. On a canvas, drawing is a loop of `fillRect` and `fillText` calls, independent of React. The terminal holds 60 frames a second with several such panels open.
:::

# The process model

## Every thread in the system

<svg class="dia" viewBox="0 0 760 300" xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif">
<rect x="0" y="0" width="760" height="300" rx="12" fill="#0d1117"/>
<g font-size="11" fill="#e6edf3">
<rect x="20" y="20" width="220" height="260" rx="9" fill="#161b22" stroke="#30363d"/><text x="34" y="44" fill="#ffc23d" font-weight="700" font-size="12.5">Main window (renderer)</text>
<rect x="34" y="58" width="192" height="30" rx="5" fill="#21262d"/><text x="44" y="77">React app · panels · data engine</text>
<rect x="34" y="96" width="192" height="30" rx="5" fill="#21262d"/><text x="44" y="115">compute.worker: GARCH, VaR, regimes</text>
<rect x="20" y="0" width="0" height="0"/><text x="34" y="150" fill="#8b949e" font-size="10.5">+ every popped-out panel is its</text><text x="34" y="164" fill="#8b949e" font-size="10.5">own renderer with its own feeds</text>
<rect x="34" y="180" width="192" height="30" rx="5" fill="#21262d"/><text x="44" y="199">preload.cjs → window.novus</text>
<text x="34" y="240" fill="#8b949e" font-size="10.5">sandboxed · context-isolated</text><text x="34" y="254" fill="#8b949e" font-size="10.5">no Node · no keys</text>
<rect x="280" y="20" width="460" height="260" rx="9" fill="#161b22" stroke="#30363d"/><text x="294" y="44" fill="#3ddc97" font-weight="700" font-size="12.5">Desktop process (main)</text>
<rect x="294" y="58" width="140" height="30" rx="5" fill="#21262d"/><text x="304" y="77">IPC handlers (138)</text>
<rect x="444" y="58" width="140" height="30" rx="5" fill="#21262d"/><text x="454" y="77">Vault · SQLite</text>
<rect x="594" y="58" width="132" height="30" rx="5" fill="#21262d"/><text x="604" y="77">CCXT service</text>
<rect x="294" y="96" width="140" height="30" rx="5" fill="#21262d"/><text x="304" y="115">Crypto swarm</text>
<rect x="444" y="96" width="140" height="30" rx="5" fill="#21262d"/><text x="454" y="115">Order-flow bots</text>
<rect x="594" y="96" width="132" height="30" rx="5" fill="#21262d"/><text x="604" y="115">Care · Telegram</text>
<text x="294" y="150" fill="#a78bfa" font-weight="700">Worker threads</text>
<rect x="294" y="160" width="100" height="30" rx="5" fill="#2a2440"/><text x="304" y="179">labWorker</text>
<rect x="402" y="160" width="100" height="30" rx="5" fill="#2a2440"/><text x="412" y="179">farmWorker</text>
<rect x="510" y="160" width="100" height="30" rx="5" fill="#2a2440"/><text x="520" y="179">dbWorker</text>
<rect x="618" y="160" width="108" height="30" rx="5" fill="#2a2440"/><text x="628" y="179">trainWorker</text>
<text x="294" y="216" fill="#ff8a95" font-weight="700">Watchdogs (eval workers)</text>
<rect x="294" y="226" width="200" height="30" rx="5" fill="#3a1d22"/><text x="304" y="245">start-up watchdog (heartbeat)</text>
<rect x="502" y="226" width="224" height="30" rx="5" fill="#3a1d22"/><text x="512" y="245">topmost watcher (heartbeat)</text>
</g>
<line x1="240" y1="150" x2="280" y2="150" stroke="#59626e" stroke-width="2"/>
</svg>

| Thread | File | Job | Why separate |
|---|---|---|---|
| Main window | `src/main.tsx` | The terminal you see | It is the UI |
| Pop-out windows | same app, `?embed=…` | One panel full-size on any screen | A frozen chart in one window cannot stall another |
| Panel maths worker | `src/pro/compute.worker.ts` | GARCH fits, value-at-risk backtests, regimes | A 10-coin GARCH refit froze the page for a second |
| Desktop process | `electron/main.mjs` | Keys, orders, swarm, care, IPC | Holds everything private |
| Lab worker | `electron/lab/labWorker.mjs` | Research runs and single backtests | Minutes of maths |
| Edge finder worker | `electron/lab/farmWorker.mjs` | Breeds and tests strategies for hours | Runs as long as the app does |
| Database worker | `electron/dbWorker.mjs` | Deleting old trades, reading history pages, WAL checkpoints | Large SQL jobs stalled the process |
| Training worker | `electron/amt/trainWorker.mjs` | Walk-forward parameter search for the order-flow bots | Thousands of replays |
| Start-up watchdog | `electron/startup.mjs` | Writes to the log while the main thread is frozen | A frozen thread cannot report itself |
| Topmost watcher | `electron/topmostWatch.mjs` | Takes "always on top" windows down if the app freezes | Frozen windows must never cover the screen |

## The bridge: one narrow, typed door

The window cannot call the desktop process's functions directly. It sends a message on a named channel and awaits the answer. The preload script turns that into a typed API on `window.novus`: `window.novus.lab.farm.state()`, `window.novus.cswarm.start()`, and so on. Every call goes through one helper that turns errors into exceptions:

@@code electron/preload.cjs | async function call(channel, ...args) | 6

On the desktop side, every channel is registered through one wrapper. It is the single most important function in the shell, because every request passes through it:

@@code electron/main.mjs | const handle = (ch, fn) => | 14

Read what it guarantees:

1. **Sealed means sealed.** Until the lock screen is passed, every channel fails except a short public list (and the swarm's own trading, which keeps running behind the lock).
2. **Services are awaited, not raced.** Channels that need the exchange services (`ccxt:`, `trade:`, `amt:`, `cswarm:`, `lab:`) wait for them, because CCXT loads after the window is up.
3. **Errors never leak signatures.** A signed exchange URL in an error message carries a signature. The wrapper strips the query string before the message reaches the window.
4. **Every answer has the same shape**: `{ ok, value }` or `{ ok, error }`. The preload turns that back into a value or an exception.

:::adr Request–response for actions, events for streams
**Chosen:** `ipcRenderer.invoke` (request and answer) for every action, such as "start the swarm" or "deploy this strategy". `webContents.send` (one-way events) for streams, such as the swarm's state each second, the edge finder's progress, CCXT market events and screen changes.

**Why:** actions need an answer and an error; streams need neither and arrive whenever they like. Mixing the two, such as polling for state, wastes work. Events also reach popped-out windows, which subscribe the same way.
:::

The 138 channels, grouped by family:

| Family | Count | Examples |
|---|---|---|
| `swarm:` | 17 | the meme swarm's wallet, buys, sells, Telegram |
| `lab:` | 17 | backtests, research, deploy, the edge finder |
| `app:` | 13 | info, lock state, full screen, stay awake, safe mode |
| `amt:` | 13 | the order-flow bots: start, stop, train, status |
| `screens:` | 10 | pop-outs, send a window to a screen, tile, dock |
| `db:` | 9 | recorded history, retention, size |
| `trade:` / `ccxt:` | 8 / 8 | orders, balances, positions; candles, tickers, markets |
| `wallet:` / `cswarm:` | 7 / 7 | wallets; the crypto swarm |
| `telegram:` / `care:` / `vault:` / `journal:` | 6 / 6 / 5 / 5 | bots, check-ins, keys, the journal |

## Window security settings

Every window, including each pop-out and the splash, is created with the same three switches. Never turn them off:

@@code electron/main.mjs | webPreferences: { | 6

- `contextIsolation: true`: the page's JavaScript and the preload live in separate worlds. A page script cannot reach into the preload's `ipcRenderer`.
- `nodeIntegration: false`: no `require`, no `fs`, no `child_process` in the page.
- `sandbox: true`: the renderer runs in Chromium's operating-system sandbox.

:::pitfall Things that undo the security
- Exposing `ipcRenderer` itself on `window` (expose functions that call fixed channels instead).
- A channel that takes a file path or a URL from the window and acts on it without checking.
- Returning a decrypted secret to the window "just to show it". The vault returns masked previews only (Book 05).
- Opening external links in the app's own window. They open in the system browser instead.
:::

# The folder layout

## The tree

```
Orderflow-terminal/
├─ electron/            the desktop process (Node, .mjs)
│  ├─ main.mjs          app lifecycle, windows, the 138 IPC channels
│  ├─ preload.cjs       window.novus: the bridge
│  ├─ vault.mjs  db.mjs dbWorker.mjs        keys and the database
│  ├─ ccxt-service.mjs  trading.mjs  clock.mjs  keyErrors.mjs  hyperliquid.mjs
│  ├─ windows.mjs windowState.mjs topmostWatch.mjs handover.mjs startup.mjs log.mjs
│  ├─ amt/              order-flow bots: engine, brain, orderflow, train, trend
│  ├─ cswarm/           the crypto swarm: cswarm, brain, agents, micro, risk
│  ├─ lab/              Strategy Lab service, its workers, the edge finder loop
│  └─ care/             check-ins, health, probation, journal, backup, Telegram remote
├─ src/                 the windows (TypeScript + React)
│  ├─ app/              shell: App, top bar, lock screen, layouts, boot
│  ├─ core/             order book, trade store, footprint, heat map, indicators
│  ├─ exchanges/        one adapter per venue + the reconnecting socket + simulator
│  ├─ market/           the hub: one live market per venue + symbol
│  ├─ panels/           60 panels + registry.tsx
│  ├─ pro/              the professional terminal: command line, workspaces, quant screens
│  ├─ lab/              backtester, library (68 rules), stats, farm, flow (the bot builder)
│  ├─ cswarm/  command/ the swarm as the window sees it; the Command Center
│  ├─ shared/           code used by both halves: Telegram, cards, ledger, Solana
│  └─ store/ ui/        settings, themes, canvas helpers
├─ server/              optional self-hosted history server
├─ e2e/                 real-app tests (Playwright driving Electron)
├─ scripts/             icons, dev runner
└─ book/                these books (yes, built by the same repo)
```

:::adr `src/shared` for code both halves use
**Chosen:** pure functions needed by both the window and the desktop process live in `src/shared` (and much of `src/lab`), written in TypeScript. The desktop process imports them directly. esbuild compiles TypeScript as it bundles.

**Why:** the backtester must be the very same code in the Lab's worker, in the window's bot builder and in the swarm's live signal (`src/lab/live.ts`). Two copies would drift, and then "what was tested" would no longer be "what trades".
:::

## Naming and comments

- Files are named for what they **are** (`risk.mjs`, `orderbook.ts`), not for patterns (`RiskManagerFactory`).
- Each file opens with a comment that says, in plain English, what it is for and why it exists. Reading only the first ten lines of every file should tell a newcomer the whole system. (It does: that is how this bundle was researched.)
- Doc comments say **why**: "Hyperliquid keeps only its last 5,000 candles of each size, so on fast candles the older ones come from Binance". The code already says **what**.

# The window side

## Workspaces and the command line

The professional terminal has three workspaces on F1–F3, and the swarm has its own view. A command line accepts function codes. A coin before the code sets the market first: `ETH GP` opens the price chart for ETH.

@@code src/pro/functions.ts | export const WORKSPACES | 5

Each function is one line of data. Adding a screen to the terminal means adding a panel and a line here, nothing else:

@@code src/pro/functions.ts | export const FUNCTIONS: Fn[] = [ | 9

## The panel registry

Every panel, from the DOM ladder to the edge finder, is registered in one list with its id, title, category, component and default settings. Layouts, pop-outs, the command line and the "add panel" menu all read this list.

@@code src/panels/registry.tsx | export const PANELS: PanelDef[] = [ | 4

:::adr Panels own their settings, layouts own their placement
**Chosen:** a panel's settings (its venue, its colours, its timeframe) are stored on the layout's tab node, so two copies of the same panel can differ. A layout (flexlayout-react JSON) only says where tabs sit.

**Why:** traders open the same chart twice at different timeframes. Settings stored per panel type would force the two copies to share them.
:::

## Hidden panels pause

A workspace you are not looking at stays mounted, so it keeps its state, but its panels stop reloading candles and redrawing. They catch up the moment they are shown. Without it, every hidden chart in every workspace would keep working for nobody:

@@code src/ui/visible.tsx | // Whether a panel is on show | 12

## Pop-out windows and several screens

Any panel pops out into its own window (⧉ on the tab bar). A pop-out is a full renderer of its own: it opens the same app at a URL like `?embed=heatmap&venue=binance`, streams its own market data, and reaches the swarm and the Lab through the desktop process like the main window does. The Screens menu sends any window to any screen to fill it, go full screen or float, and tiles windows into halves and quarters that cover the taskbar. Book 05 explains the safety net that stops "always on top" windows ever trapping you.

@@fig screens.jpg | The Screens menu: every screen and every window on it. Send any window anywhere, full screen or tiled.

## Themes and the look

Black and chrome is the house style, but the terminal ships with several themes, among them professional flat ones and amber "terminal" ones. Colours are defined once per theme and read both by CSS (as variables) and by the canvas renderers (as a colour object), so a theme change reaches every chart.

:::tip Density is a feature
Professional terminals show a lot at once. Use a compact base font (11–12 px), monospaced numbers so columns line up, and colour only where it means something (up, down, warning). Leave decoration to the covers.
:::

# State and data flow

## Four kinds of state

| Kind | Example | Where it lives | How it moves |
|---|---|---|---|
| **Settings** | theme, layouts, panel configs | zustand store persisted to `localStorage` | Read at start, saved on change |
| **Live market data** | trades, books, funding | The market hub in each window (ring buffers) | WebSocket → adapter → hub → panels |
| **Engine state** | the swarm, the edge finder, the bots | The desktop process (and its workers) | Pushed to windows as events, about once a second |
| **Durable records** | keys, journal, recorded trades, deployed strategies | SQLite and JSON files in the user-data folder | Read and written by the desktop process only |

## Settings that never crash the app

`localStorage` throws in some situations: private mode, blocked storage, previews. A terminal that will not start because a setting could not be read is unacceptable, so every read and write is wrapped:

@@code src/store/settings.ts | /** localStorage wrapper that never throws | 22

## The market hub

Each window keeps one live **market** per venue and symbol: its trades in a fixed-size ring buffer, its order book, its liquidations and its statistics. A panel never opens its own socket. It asks the hub for a market, and the hub opens the socket the first time and shares it with every other panel that asks. Ten panels on BTC means one connection, not ten. Book 02 builds the hub lesson by lesson.

## Engine state pushed, not polled

The swarm runs in the desktop process whichever screen is open. Once a second it pushes its state (open positions, coins, gauges' inputs, the latest log lines) to every window. The window's store simply replaces its copy. Panels that show the swarm re-render from the store, so there is no polling and no request storm when five panels show the same thing.

:::why Why not a shared database between halves?
Because the window must never touch durable data directly. Pushing a read-only snapshot keeps every write in one place, the desktop process, where it can be checked, logged and kept consistent.
:::

# Persistence

## The user-data folder

Everything the app keeps lives in one folder per user: `%APPDATA%\Novus Ordo` on Windows.

| File or folder | Holds |
|---|---|
| `novus.db` (+ `-wal`) | SQLite: key/value settings, encrypted secrets, recorded trades, wallets, the order log, bot trades |
| `vault.key` | A random 256-bit key, only when the operating system's key store is unavailable |
| `logs/novus.log` | Start-up timings and every error, from both halves |
| `startup.json` | How far the last start got (for self-healing starts) |
| `running.json` / `show-ack.json` | The running copy's process id, and its "my window is up" answer (hand-over) |
| `safe-mode.json` | Whether the next start runs without the graphics card |
| `window-state.json` / `panel-windows.json` | Window sizes and positions; popped-out panels to restore |
| `lab/` | Candle cache, research results, `deployed.json`, `farm.json` (the edge finder's settings and survivors) |
| `config.json` | Desktop settings that must be read before the window exists |

## The schema

@@code electron/db.mjs | CREATE TABLE IF NOT EXISTS kv | 39

:::adr SQLite in WAL mode with a worker for the heavy jobs
**Chosen:** one SQLite file in write-ahead-log mode. The desktop process keeps a connection for small, quick reads and writes. A database worker thread opens its own connection for the slow jobs: deleting old recorded trades in small chunks, reading a market's history as typed columns a page at a time, and checkpointing the log.

**Why:** deleting a million recorded trades in one statement stalled the whole desktop process, swarm included, for seconds. In chunks on a worker, nobody notices.
:::

# Start-up and shutdown

## Only one copy

Two copies of the terminal would fight over the database and could both trade. The first thing the app does is claim a single-instance lock:

@@code electron/main.mjs | const primary = app.requestSingleInstanceLock(); | 3

A second copy cannot just quit, though. Version 1.8 fixed a bug where a stuck first copy, alive in Task Manager with no window, swallowed every later click. Now the running copy writes a small "my window is showing" answer file each time it is asked. The new copy waits a few seconds for that answer, and if it never comes, offers to close the stuck copy and start again. Book 05 has the full incident.

## The start-up steps

Start-up is a named sequence of steps, each written to the log with its time:

@@code electron/startup.mjs | export const STEPS | 1

1. **starting**: logging and crash markers are set up, and a small "starting" window appears at once, saying which step it is on.
2. **database**: SQLite opens (and migrates its schema).
3. **background engine**: the care service starts.
4. **menus and messages**: the IPC handlers are registered.
5. **main window**: the window is created, still hidden.
6. **page**: the page has loaded.
7. **shown**: the window is on screen and the splash goes.
8. **extras**: stay awake, the topmost watcher, power monitoring.
9. **running**: the start is done.

The exchange services (CCXT, about 1,000 files) load after the window is up, because nobody should stare at a blank screen while a library they do not need yet loads:

@@code electron/ccxt-service.mjs | // CCXT is large | 6

:::field Self-healing starts
A watchdog thread writes to the log if the main thread stops answering, naming the step it froze on. A start that never showed its window is noticed by the next start, which runs without the graphics card. A start that froze in the extras makes the next one skip the extras. Both are written up in Book 05.
:::

## Shutdown

Closing the app stops the swarm's new trades (open trades keep their exchange-side stops), stops the bots, releases the stay-awake lock, removes the crash marker and closes the database cleanly. A marker still there at the next start means the last session ended badly (a crash, a power cut, Windows restarting). That, with the last errors from the log, is sent to your phone once you unlock.

# Building and running

## The scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server: the windows in a browser, with the simulator as a market |
| `npm run desktop:dev` | Bundles the desktop process, then runs Vite and Electron together |
| `npm run build` | Type-checks, then builds the windows into `dist/` |
| `npm run build:main` | esbuild bundles `electron/main.mjs` and each worker into single files in `dist-electron/` |
| `npm run desktop` | Build everything and start the app |
| `npm test` | 700 unit tests (Vitest) |
| `npm run e2e:desktop` | The full real-app test (Book 07) |
| `npm run dist:win:local` | A Windows build from any OS: an unpacked folder, a portable exe and a zip |

## Bundling the desktop process

```json
"build:main": "esbuild electron/main.mjs --bundle --platform=node --format=esm --target=node22
               --outfile=dist-electron/main.mjs --external:electron --external:ccxt
            && esbuild electron/lab/farmWorker.mjs --bundle ... --outfile=dist-electron/farmWorker.mjs
            && (the same for labWorker, dbWorker and trainWorker)"
```

Each worker is its own bundle, because a worker is started from a file path. CCXT stays external (it is loaded lazily from `node_modules`). The workers are listed under `asarUnpack` in the packaging settings, because a worker thread cannot start from inside the app's archive.

:::pitfall Packaging traps
- **Workers inside the asar archive** will not start. Unpack them.
- **`.map`, `.d.ts` and `.md` files** bloat the package. Exclude them.
- **CCXT's own `dist/` folder** duplicates its source. Exclude it.
- **Icons on Windows builds made from Linux** need Wine with electron-builder's default editor. A small pure-JS script stamps the icon instead (`scripts/set-exe-icon.mjs`).
:::

# The design language

## Plain English is part of the architecture

Every decision the terminal makes is put into words at the moment it is made, because the person who owns the money must be able to follow it. "Council: TRADE — 4 for, 1 against (score 2.5)". "Micro held it 12 s until the timing cleared (a liquidation cascade against it is still running)". "The price moved 21.4 bps away while it waited at 99.99 — chasing would cost more than the edge".

Design for this from the start:

- Every engine function that decides something returns **the decision and the reason**, as a string a person can read.
- Logs, Telegram messages and panels show the reason, not a code.
- Numbers carry units: bps, R (risk units), %, $, seconds.

## The checklist for a new part

Before you add any new part to the system, answer these. The rest of the bundle shows them answered for every part of Novus Ordo.

:::list A new part's design checklist
1. Which half does it run in, and if it is heavy, which thread?
2. What does it read, and what does it write? Who else writes the same thing?
3. What are its channels (actions) and events (streams)?
4. What does it say, in words, when it decides something?
5. How does it fail, and what does the user see and get sent when it does?
6. What are its unit tests, and what does the real-app test check?
7. Does it touch money or keys? Then Book 05's checklist applies.
:::

Next: Book 02, *The Data Engine*, where the first live price appears on your screen.
