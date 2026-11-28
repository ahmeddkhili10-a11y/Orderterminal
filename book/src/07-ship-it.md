# The notebook

<p class="lead">This book is an engineering lab notebook. It shows how Novus Ordo is tested, measured and shipped: the test pyramid, the real-app harness, the soak test, the case files of real performance bugs (each with its measurements before and after), the bugs in the tests themselves, and the release runbook that turns a commit into a Windows zip someone can double-click.</p>

## The numbers

| Measure | Value |
|---|---|
| Unit tests | 700, in 68 files, about 60 seconds |
| Real-app test scripts | 15 (boot, launch, desktop, care, tiles, startup, soak, …) |
| Real-app desktop check | 183 checks in one run |
| Soak test | 15 minutes, a sample a minute, then minimised for 3 minutes |
| Pass bars (soak) | desktop process never stalled ≥ 250 ms; page never froze ≥ 400 ms; memory level; back from minimised in < 1.5 s |
| Last release's soak | longest main-process stall 157 ms; longest page stall 84 ms; page memory 68 → 68 MB |

## The method in one line

**Measure, change one thing, measure again, and keep the test.** Every case file in this notebook follows it.

# Testing strategy

## The pyramid

| Level | Tool | What it proves | Speed |
|---|---|---|---|
| **Pure functions** | Vitest | A rule, a formula, a sizing decision, a message's words | Milliseconds |
| **Engines with fakes** | Vitest + injected clock, sleep and exchange | The swarm, the lab service, the care loop: whole behaviours | Seconds |
| **The real app** | Playwright driving Electron | Windows open, data flows, buttons work, nothing freezes | Minutes |
| **Soak** | Playwright + timers | No lag and no memory growth over time | 15–20 minutes |

## Design for testability: inject time and the world

Every engine takes its clock, its sleep and its exchange as constructor arguments. Tests pass fakes, so a 30-second timing hold runs in a millisecond and a day of trading runs in a test:

@@code electron/cswarm/entries.test.mjs | function setup({ live = false, status = null } = {}) { | 32

:::adr Pure functions for every rule
**Chosen:** every rule that decides something (sizing, council votes, order building, health states, message text) is a pure function of its inputs: no clock, no network, no global state.

**Why:** a pure function is tested with a table of inputs and expected outputs, in milliseconds, without mocks. The swarm's risk manager has a test for every rule; the order builder has one for every venue quirk; the Telegram messages are tested *as written*.
:::

## Testing the words

Messages are pure functions of a snapshot, so their exact wording is tested. A test that says "the price moved 21.4 bps away while it waited" is a test that the user will understand what happened.

@@code electron/cswarm/entries.test.mjs | it('paper: the price ran away while it waited | 11

# The real-app harness

## Driving Electron with Playwright

Playwright's `_electron.launch` starts the real app (the same bundled files that ship) and gives you each window as a page. The harness:

- **Isolates user data:** `NOVUS_USER_DATA` points the app at a fresh temporary folder, so tests never touch your real keys or settings.
- **Seeds what it needs:** a throwaway ledger key; a year of hourly and six months of 15-minute fake candles in the lab's cache, so the edge finder runs with no exchange in reach.
- **Switches off what it must:** `NOVUS_NO_FARM=1` stops the edge finder from starting by itself, so the test starts it by hand.
- **Uses the simulator** for live data (Book 02, lesson 17).
- **Takes screenshots** at every step, into `e2e/screenshots/`.

## The first window is not the terminal

Since version 2.0 the first window to open is the start-up splash. A test that took `firstWindow()` got the splash and failed in confusing ways. The helper waits for the terminal itself:

@@code e2e/unlock.mjs | export async function terminalWindow( | 10

## Test hooks, only in tests

A few environment variables exist only for tests. `NOVUS_TEST_FREEZE_MS` freezes the main thread during start-up, so the start-up test can prove that the splash stays visible and that the watchdog writes the stalled step into the log while the app is frozen:

@@code electron/main.mjs | if (Number(process.env.NOVUS_TEST_FREEZE_MS) > 0) { | 3

:::pitfall
- A hook that is easy to set by accident in production. Name hooks unmistakably (`NOVUS_TEST_…`) and keep them harmless.
- Tests that share user data. Each run gets a fresh folder.
- Tests that pass because the data happened to be there. Seed exactly what each test needs, and nothing it does not.
:::

## Screens on a server

The real-app tests run on a Linux server with no screen, using a virtual display (`Xvfb :99`). The tile tests check what is actually on screen by capturing the display with ImageMagick (`import -window root`) and measuring bright pixels in regions, for example that a "starting" window really is visible while the app is frozen.

# The soak test

## What it measures

The soak test leaves the terminal running a busy layout with the edge finder breeding, and samples every minute:

| Sample | How |
|---|---|
| Desktop process stall | A 10 ms timer in the main process; the worst lateness in the minute (`mainMax`) and how many stalls passed 100 ms |
| Page stall | Long tasks from the page's `PerformanceObserver` (`longtask`) |
| Memory | Main-process heap, page heap, resident memory |
| Work done | Bots tried and survivors in the edge finder |

Then it minimises the window for 3 minutes and restores it, timing the first frame.

@@code e2e/soak.mjs | expect(worstMain < 250 | 5

## A real run (version 2.1)

| t | main stall (ms) | page heap (MB) | main heap (MB) | bots tried | survivors |
|---|---|---|---|---|---|
| 8 min | 88 | 68 | 152 | 1,907 | 146 |
| 10 min | 157 | 68 | 150 | 2,347 | 155 |
| 12 min | 30 | 68 | 153 | 2,792 | 159 |
| 15 min | 57 | 68 | 177 | 3,937 | 160 |
| minimised | 38 | 68 | 193 | 4,621 | 160 |
| restored | 11 | 68 | 208 | 4,640 | 160 |

Restored in 31 ms; the first frame in 14 ms. **Soak check passed.**

# Case files: performance

:::incident Case 1 · The Micro agent's 35 µs trade
**Observed:** a stress run fed the new Micro agent 500 trades a second for 5 minutes (150,000 trades). It averaged **34.6 µs per trade**, over the 20 µs bar, in the part of the app that keeps the screen moving.

**Hypothesis:** expiring old trades with `Array.shift()`. On a long array, removing the first element moves every other element along.

**Change:** a bookmark (`head`) that moves past expired trades, and compacting the array only when the expired part is large (over 4,096 and over half).

**Measured after:** **0.65 µs per trade** (53× faster). The whole swarm's feed handling, in a stress run of 8 coins × 300 trades a second, went from **2.6 % to 0.1 %** of one processor core; the slowest single message from 4.1 ms to 0.9 ms; event-loop lag from 60 ms to 3 ms.
:::

@@code electron/cswarm/micro.mjs | // expired trades are skipped by moving a bookmark | 8

:::incident Case 2 · The GARCH panel froze the mouse
**Observed:** a volatility panel refitting GARCH for ten coins every five minutes froze the page, mouse included, for a second or more. Each fit takes tens of milliseconds per coin.

**Change:** heavy panel maths (GARCH fits, regime models, value-at-risk backtests) became plain functions of the candles, run on one shared worker (`compute.worker.ts`). A hook hands a task to the worker and keeps showing the last answer until the new one arrives, so nothing flickers. Where a worker cannot be had, the task runs after the frame is drawn.

**Measured after:** no page stall from the panel; the soak test's page stall stays under 100 ms with the panel open.
:::

:::incident Case 3 · Hidden panels burned CPU
**Observed:** a full layout used CPU even when you were looking at another workspace, because hidden panels kept reloading candles and redrawing lists.

**Change:** a visibility hook (Book 01). A hidden panel stays mounted, so it keeps its state, but stops reloading and drawing; it catches up the moment it is shown.

**After:** panels in a workspace you are not looking at do no work at all; the soak test runs a full layout with hidden workspaces inside its stall and memory bars.
:::

:::incident Case 4 · Deleting old trades stalled the swarm
**Observed:** pruning recorded trades older than the retention period in one `DELETE` held the desktop process for seconds, swarm included.

**Change:** a database worker with its own connection deletes in small chunks and checkpoints the write-ahead log passively.

**After:** pruning no longer holds up the desktop process; the swarm and the windows carry on while it runs.
:::

:::incident Case 5 · The edge finder ran laptops out of memory
**Observed:** after hours, the edge finder's worker grew without end: every rule's worked-out series (averages, volatilities) was cached for every candidate.

**Change:** a memory budget on the cache (about 320 MB, oldest first out), at most 8 coins at once, and the old candles' series released the moment fresh candles arrive.

**Measured after:** the 15-minute soak, breeding 4,640 bots, stays inside its memory bar (main-process heap 140 → 177 MB, against a limit of 1.6× + 40 MB; the page's 68 → 68 MB).
:::

:::incident Case 6 · How fast is a 1-minute backtest?
**Question:** does adding 1-minute candles (43,200 a coin for 30 days) slow the edge finder?

**Measured:** six backtests on 43,200 one-minute candles took **60 ms**; the same six on 35,040 fifteen-minute candles took 122 ms. The new rules' live signals cost at most 14 ms per update; the slowest learned rule (a neural network) 272 ms on 11,520 candles.

**Change:** none needed for the backtests (they run on the worker). For the live swarm, a pause between strategies (`setImmediate`) so one slow calculation never holds up the app.
:::

# Case files: correctness

:::incident Case 7 · The 1-minute strategy that could never fire
**Found by:** reasoning, not a test failure. A deployed strategy is warmed up on the last 3,000 candles; many rules look back a week, which is 10,080 one-minute candles.

**Consequence:** a 1-minute strategy, once deployed, would compute `NaN` for its weekly indicators forever and never trade, silently.

**Change:** keep at least eight days of candles (32 for rules that read the 30-day feature table), at most 12,000; on Hyperliquid, which keeps only its last 5,000 candles, join older 1-minute candles from Binance scaled to Hyperliquid's price, the same joined history the edge finder tested on.

**Test added:** a 1-minute deployment loads 11,520 candles from two sources with no price jump at the seam; 5-minute and slower candles fit in Hyperliquid's own history and make no Binance call.

**Lesson:** after adding a new *speed*, check every place that assumed the old speeds.
:::

:::incident Case 8 · The extra download nobody asked for
**Observed:** a unit test failed after the change above: an hourly strategy with only 400 candles of history triggered a Binance download.

**Cause:** the "fetch older candles" rule fired whenever the exchange returned fewer candles than wanted, including when a coin simply had little history.

**Change:** backfill only when Hyperliquid's 5,000-candle limit is the reason, which happens only when more than 5,000 are wanted.

**Lesson:** the existing tests protected an unwritten rule ("no extra downloads"). Keep tests like that.
:::

# Case files: the tests themselves

Tests have bugs too. These cost real time.

:::incident Case 9 · CSS made a test fail
**Observed:** a new check for the "Micro · entries" gauge failed, but the count of gauges was right.

**Cause:** the gauge labels are styled `text-transform: uppercase`. Playwright's `innerText` returns the text **as displayed**: "MICRO · ENTRIES".

**Change:** case-insensitive matching for display text.

**Lesson:** test what the user sees, and remember that CSS changes what that is.
:::

:::incident Case 10 · A default changed, a test expected the old world
**Observed:** after making the 1- and 5-minute paces on by default, the edge finder's "data up to date" check failed.

**Cause:** the test seeds only hourly and 15-minute candles. With the new paces on, the app honestly reported missing 1- and 5-minute data. The app was right; the test was out of date.

**Change:** the test asserts the new defaults, then switches the new paces off before seeding.
:::

:::incident Case 11 · A flaky test under load
**Observed:** "the screen is sent only what changed" failed in the full suite while a 15-minute soak ran beside it.

**Diagnosis:** run the file alone three times: 19/19, 19/19, 19/19. A timing-sensitive test, slowed by the machine's load.

**Lesson:** never re-run until it passes and move on. Prove it is timing (alone, repeated), write it down, and fix the test's timing assumptions when you can.
:::

:::incident Case 12 · The harness killed the app it was timing
**Observed:** the soak test "failed" with exit code 124 and "Application exited".

**Cause:** `timeout 900` ended the run at 15 minutes, but the soak itself runs 15 minutes **plus** start-up. GNU `timeout` signals the whole process group, so the app died with the test runner.

**Lesson:** give long tests a time limit with room to spare, and read exit code 124 as "the harness's limit", not "the app failed".
:::

# Continuous integration

Two GitHub Actions workflows run on every push:

```yaml
# .github/workflows/ci.yml (shape)
jobs:
  check:   # Ubuntu, Node 22
    - npm ci
    - npm run typecheck
    - npm test
    - npm run build
  e2e:     # needs: check
    - npx playwright-core install --with-deps chromium
    - npm run e2e          # browser smoke and venue tests
    - upload e2e/screenshots as an artifact
```

A second workflow builds the desktop app for Windows, macOS and Linux on a tag (`v*`) or by hand, each on its own operating system's runner.

# Packaging for Windows

## The build

```bash
npm run dist:win:local
# = npm run build                    the windows (Vite)
# + npm run build:main               the desktop process and each worker (esbuild)
# + electron-builder --win dir       an unpacked app in release/win-unpacked
# + node scripts/set-exe-icon.mjs    the icon and product details, stamped in pure JS
# + electron-builder --win portable zip --prepackaged release/win-unpacked
```

Built on Linux, so the icon is stamped with a pure-JavaScript resource editor (`resedit`) instead of Wine.

## Verify the build carries your change

Before shipping, search the packaged archive for strings from the change. It is the fastest proof that a stale bundle did not slip in:

```bash
grep -c -a -F "Quarter-hour opening flow" release/win-unpacked/resources/app.asar   # 3
grep -c -a -F "2.1.0"                    release/win-unpacked/resources/app.asar   # 1
```

## What the user downloads

A zip with **one top-level folder** (`Novus Ordo v2.1/`) holding the app and a `START HERE.txt`:

- How to close any running copy first (Task Manager → End task).
- Where to keep the folder, and how to pin the app to the taskbar.
- What is new in this version, in plain words.
- Where the log is (`%APPDATA%\Novus Ordo\logs\novus.log`) if anything goes wrong.
- That keys, strategies and settings live in the user's own profile folder, so a new version picks them up.

Then `unzip -tq` to check the archive, and a search of the package for anything key-shaped before it leaves the machine.

## Versioning

The version lives in `package.json` (and its lock file). It appears in the log's first line (`starting Novus Ordo 2.1.0 …`), in backups, and in the build's file names. One number, everywhere.

# The release runbook

:::list Release
1. All unit tests pass (`npm test`); the type check passes (`npm run typecheck`).
2. Build: `npm run build && npm run build:main`.
3. Real-app tests on the built files: boot, launch, desktop, care, tiles, startup.
4. Soak: 15 minutes, with a time limit of at least 25.
5. Read every ✗ line. A failure in a test is investigated, never re-run away.
6. `npm run dist:win:local`; search the archive for the change's strings.
7. Package the folder and `START HERE.txt`; zip; `unzip -tq`.
8. Search the package and the repository for secrets. Zero hits.
9. Commit, push, tag.
10. Write the release note in plain words: what changed, what to do, what to watch.
:::

Next: Book 08, *The Operator's Playbook*.
