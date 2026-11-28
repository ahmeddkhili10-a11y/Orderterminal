# The threat model

<p class="lead">A trading terminal holds the keys to your money and runs unattended. This book is about keeping both safe: from attackers, from leaks, from crashes, and from your own bugs. It starts with a threat model, gives the controls with their real code, then the incident reports from building Novus Ordo, and ends with checklists you can run before every release.</p>

## What you are protecting

| Asset | Worst case if lost | Primary control |
|---|---|---|
| **Exchange and wallet keys** | Funds traded badly or stolen | Trade-only keys; vault; keys never reach the window |
| **Funds on the exchange** | Losses beyond plan | Risk manager; order limits; exchange-side stops |
| **Your setup** (strategies, journal, settings) | Weeks of work gone | Encrypted backups |
| **Availability** | Positions unmanaged while the app is down | Exchange stops; crash markers; watchdogs; phone alerts |
| **Privacy** | Balances, positions or keys exposed | Lock screen; no secrets in logs or messages; private chat only |

## Who and what can hurt you

| Threat | How | Controls (chapter) |
|---|---|---|
| Malicious web content | A news item, a chart page or an injected script runs in a window | Sandboxed, context-isolated windows with no Node and no keys (Book 01; 2) |
| Malware on the PC | Reads files, logs keystrokes | Keys encrypted by the OS key store; trade-only keys that cannot withdraw (2) |
| Leaks | A key in a log, an error message, a screenshot, a chat | Masked previews; signatures stripped from errors; never paste keys anywhere (2, 8) |
| Someone at your computer | Opens the app while you are away | Ledger lock; sealed channels (3) |
| Someone in your Telegram | Sends /stop or deploys a strategy | Only your chat is answered; confirm taps expire (Book 06) |
| Your own bugs | A sizing error, an order loop | Order caps, rate limits, price sanity checks, unit tests (4) |
| Outages | App crash, power cut, internet down, GPU crash, laptop sleep | Exchange stops; crash markers; watchdogs; stay awake (7) |

:::adr The one rule that matters most
**Chosen:** the keys that the terminal holds can **trade but never withdraw**. On centralised exchanges, the API key has trading permission and no withdrawal permission (or read-only, until you tick "Allow trading"). On Hyperliquid, the terminal holds an **API wallet** (an "agent") that can trade but cannot withdraw, and it refuses your main wallet's private key outright.

**Why:** every other control can fail. A key that cannot withdraw caps the worst case at bad trades, which the risk limits and exchange stops then bound.
:::

# Keys

## The vault

API keys are encrypted before they touch the database. The window never receives them: it sees labels and masked previews (`••••3f9a`). Decryption happens in the desktop process at the moment a key is used.

@@code electron/vault.mjs | encrypt(obj) { | 8

Two back-ends, chosen automatically:

| Back-end | When | How |
|---|---|---|
| `os` | Windows (DPAPI), macOS (Keychain), Linux with a real keyring | Electron's `safeStorage` encrypts with the operating system's user key. The data is useless on another account or another PC |
| `local` | No real OS key store (Linux `basic_text`) | AES-256-GCM with a random 256-bit key file beside the database (file mode 600). The UI says "local key" so you know |

:::pitfall
- Returning a decrypted key to the window "to show it once". Never. Show a masked preview and a "test key" result instead.
- Logging a request URL with its signature. The IPC wrapper strips query strings from errors (Book 01). Do the same in your logs.
- Keeping keys in `.env` files inside the project. They end up in git. The vault exists so that never happens.
:::

## Hyperliquid: the API wallet

A Hyperliquid account *is* a wallet. Its private key can do everything, including withdraw. So the terminal trades through an **API wallet** you generate and authorise once on hyperliquid.xyz (More → API). You save two things: your **main account's address** (public, where your USDC sits) and the **API wallet's private key**.

@@code electron/hyperliquid.mjs | export const SAME_WALLET | 2

The key test checks three things:

1. The address derived from the saved key is **not** the main account's (if it is, you pasted the main key, and it is refused).
2. The agent is **approved** for that account (read from the account's list of agents).
3. The approval has **not expired** (agents have a `validUntil`).

:::warn Never the main key
If you ever paste a main wallet's private key, or any seed phrase, anywhere (a chat, a form, an email), treat it as compromised. Move the funds to a new wallet and revoke the old API wallets. See the incident in chapter 8.
:::

## Centralised exchanges

- Create the key with **read** permission only to start. Tick **trade** only when you arm live trading. Never tick **withdraw**.
- Restrict the key to your IP address where the exchange allows it.
- Exchanges reject keys with terse codes (Binance −2015). The terminal turns them into a checklist, including the public IP the exchange sees (`electron/keyErrors.mjs`).
- Signed requests carry a timestamp; a drifted Windows clock breaks every private call. Authenticated clients sign with the **exchange's** time (`electron/clock.mjs`).
- For South African rand trading on Luno, the key needs **trade** permission only. Never **send**.

# The lock

## The ledger key

The terminal opens behind a lock screen. Its **ledger key** (a number you choose) is never stored, only a salted SHA-256 digest of it:

@@code src/shared/ledger.ts | export async function makeLedger( | 6

Wrong attempts slow down: 5 free tries, then a 30-second wait that doubles each time.

## Sealed means sealed

Until the key is entered, every IPC channel refuses to answer except a short public list, and the swarm's own trading, which keeps running behind the lock (Book 01's `handle` wrapper). DevTools are closed while sealed. Pop-out windows are hidden. Locking again (the top-bar Lock button) re-seals everything.

:::idea Harden the lock
SHA-256 is fast, which is the wrong property for a password hash: anyone who copies the settings file can try millions of numeric keys a second offline. For your build, derive the digest with a slow function (**scrypt** or **Argon2**, as the backup file already does), use a key of 8 or more digits, and keep the digest in the OS key store instead of plain settings. The online lock-out is not enough on its own.
:::

# Order safety

## Every order is checked before it leaves

Orders are built by pure functions, so every rule is unit-tested without touching an exchange:

@@code electron/trading.mjs | export const DEFAULT_LIMITS | 1

| Check | Default | Stops |
|---|---|---|
| **Allow trading** switch | off | Any order from a key you have not armed |
| **Notional cap** | $1,000 per order | A typo of 100× the size |
| **Rate limit** | 10 orders a minute | An order loop from a bug |
| **Price sanity** | within 50 % of the reference price | A limit price with a decimal in the wrong place |
| **Exchange quirks** | per venue | Rejections that would leave a position half-open |

The swarm and the bots go through the same path, so their orders obey the same limits.

## Exits that do not depend on the app

- **Reduce-only** for every close and stop, so a close can never open a position the other way.
- **An exchange-side stop-market** on every live position, half a risk unit beyond the swarm's stop (Book 04).
- **Hyperliquid slippage limits:** entries at most 2 % from the price; closes and stops keep 5 % so they always fill.

# Backups

Your whole setup fits in one password-protected file: keys, settings and layouts, the Strategy Lab (research, deployed strategies, the edge finder's survivors), the swarm's book and what its forest learned, the journal, the bots and their trade log. Recorded tick history and downloaded candles are left out, because they come back from the exchanges.

:::formula
key = scrypt(password, random salt)
file = AES-256-GCM(key, gzip(contents))   with a random IV and an authentication tag
:::

The vault on a computer is locked to that computer (the OS key store), so keys are re-encrypted with the backup password when exported. Without the password the file cannot be read, and nobody can recover the password, so keep it as carefully as the file.

# Wallets

## Connecting Phantom without trusting a web page

Phantom is a browser extension, so it cannot inject into the Electron window. The terminal serves a one-time page on `127.0.0.1`, opens it in your default browser where Phantom lives, asks Phantom to connect and sign a random nonce, and verifies the **ed25519 signature** in the desktop process before trusting the address. The app only ever receives the public key: no private key and no transaction signing.

## Proving a wallet from a phone

Signing in a browser extension is awkward on a phone. Instead, the owner sends a small, exact amount of SOL (between 0.001001 and 0.001999, never a round number) from Phantom to the swarm wallet. Only the holder of that wallet's key can sign the transfer, so the address it came from is proven. The check expires after 30 minutes and refuses exchange-sized and program accounts (an exchange's hot wallet is not yours).

## A hot wallet that trades by itself

The meme swarm (an optional Solana extension) signs its own swaps with a wallet key from the vault, which never leaves the desktop process. Hard limits live in the desktop process, not the window: a cap per buy, a cap on SOL spent per day, SOL kept back for fees, and nothing bought until the wallet is armed for live trading.

# Reliability engineering

An unattended trading app must survive its own failures and tell you about them. These are the mechanisms, each written in response to a real failure.

## Crash markers

A small marker file exists while the app runs and is removed when it closes properly. A marker found at start means the last session ended badly: a crash, a power cut, Windows restarting. That, and the last errors in the log, are sent to your phone once you unlock. A planned restart (safe mode, a restored backup) writes "planned" first, so it is not reported as a crash.

## The start-up watchdog

A frozen thread cannot report itself. So a second thread, started first, watches a heartbeat that the main thread counts up. If the count stops, the watchdog writes to the log, naming the start-up step the app froze on, and keeps writing while the app is frozen:

@@code electron/startup.mjs | export function makeStallWatch( | 24

## Self-healing starts

| What the last start did | What this start does |
|---|---|
| Never got its window on screen | Runs without the graphics card (safe mode), and keeps doing so once that works |
| Froze while starting the extras (stay awake, the topmost watcher) | Leaves the extras off this time |
| Closed normally | Starts normally |

## The topmost watcher

Tiles and maximised pop-outs sit above the taskbar while Novus Ordo is the app in use. If the app then froze, nothing in it could take them down, and frozen, blank windows would cover every screen, Task Manager included. A watcher on its own thread checks the app's heartbeat. When it stops for 6 seconds while windows are on top, the watcher takes them down itself, through Windows, from outside the frozen app:

@@code electron/topmostWatch.mjs | export function notTopmostScript( | 4

The app also suspends "always on top" by itself during anything risky: a GPU hiccup, a window that stops responding, switching to another app. And **Ctrl + Alt + Shift + Q** quits at once, whatever the windows look like.

## GPU crashes

@@code electron/main.mjs | app.on('child-process-gone', | 26

The graphics process restarts by itself, so the app is **not** restarted under you. Every window is told to redraw (`webContents.invalidate()`), topmost windows step back for a minute, and the next start runs without the graphics card. Only a second crash, or a window that really stays blank, asks to restart in safe mode.

## Stay awake

While the terminal is open, the screen stays on and the laptop does not sleep or lock (`powerSaveBlocker('prevent-display-sleep')`), so the swarm keeps trading and the edge finder keeps searching. Close the app and normal sleep returns at once. A top-bar button and Ctrl + Alt + A toggle it. If the laptop sleeps anyway (lid closed, low battery, an update), your phone is told when it wakes, with how long it slept.

# Incident reports

Every mechanism above exists because something went wrong. These are the post-mortems: symptom, cause, fix and lesson. They are the most valuable pages in this book.

:::incident 1 · "I've clicked eight times and nothing has opened"
**Symptom:** after an update, double-clicking the app showed nothing. Task Manager showed it running. The log stopped mid-way and said nothing.

**Cause:** a first copy had hung during start-up, before its window appeared. Every later click started a second copy, which found the single-instance lock taken, asked the first copy to show itself, and quit. The first copy never answered, because it was stuck.

**Fix:** (1) the running copy now writes an **acknowledgement file** once its window is really on screen; a new copy waits a few seconds for it, and with no answer offers to close the stuck copy and start fresh. (2) A **splash window** appears at once and names the step. (3) The **watchdog thread** writes stalls into the log, naming the step. (4) A start that never showed its window makes the next one run in safe mode.

**Lesson:** a failure the user cannot see is the worst kind. Make start-up visible, logged and self-healing.
:::

:::incident 2 · "It says it got stuck while opening"
**Symptom:** the new splash said the start was stuck, during *extras*.

**Cause:** one of the extras (stay awake, the topmost watcher, power monitoring) hung on that machine.

**Fix:** the start-up record notes the step; a start that froze in *extras* makes the next start skip them. The app works, and the log says what to investigate.

**Lesson:** degrade instead of failing. Optional features must never block the core.
:::

:::incident 3 · Frozen windows over the taskbar
**Symptom:** with pop-outs tiled over the taskbar, a GPU hiccup left blank windows covering every screen, and the user could not reach Task Manager.

**Fix:** the topmost watcher on its own thread (above), "always on top" only while the app is in use, a 60-second step-back on any GPU event, and an emergency quit shortcut.

**Lesson:** any feature that takes over the screen needs an off switch that works when the app does not.
:::

:::incident 4 · Telegram went quiet
**Symptom:** trade cards arrived, but daily check-ins, warnings and the weekly report never did.

**Cause:** the background engine was only given the chosen Telegram bot when the "answer commands" box was ticked. With it unticked, it had no bot and sent nothing, silently.

**Fix:** the bot chosen at the top of the Telegram panel is synced to the background engine always. Every message now passes through a **delivery record**: the panel's last line says whether the latest message arrived, or exactly why not (token revoked, chat changed, Telegram unreachable), with a plain-text fallback when formatting is rejected.

**Lesson:** "no news" must never be ambiguous. Record delivery, and show failures where the user looks.
:::

:::incident 5 · A private key in a chat
**Symptom:** during set-up, a wallet's private key was pasted into a chat with a request to "put it in the swarm".

**Response:** the key was **not** written into any file, code, commit or log; a search of the repository confirmed it appeared nowhere. The owner was advised to treat the key as exposed: generate a new API wallet on Hyperliquid, revoke the old one, move funds if the pasted key could withdraw, and enter the new key only in the terminal's own Keys screen, where it is encrypted.

**Lesson:** a secret pasted anywhere is a secret shared. The only safe path for a key is directly into the vault. Design your set-up screens so that is also the easiest path.
:::

:::incident 6 · The app restarted itself mid-load after a GPU crash
**Cause:** the first GPU-crash handler restarted the whole app. That cut the page off mid-load, and to the user it looked like a crash loop.

**Fix:** let the GPU process restart by itself, redraw the windows, and switch to safe mode at the next start; restart now only on a second crash or a window that stays blank.

**Lesson:** the recovery must be gentler than the failure.
:::

:::incident 7 · "It turns off at about ten to ten"
**Symptom:** the laptop went to sleep in the morning and the swarm stopped trading.

**Fix:** stay awake while the app is open, off the moment it closes, a toggle, and a "slept for 3 h 12 min" message on waking.

**Lesson:** the operating system is part of your runtime. Power settings, updates and sleep are failure modes too.
:::

# Checklists

:::list Before you arm live trading
- [ ] The exchange key cannot withdraw (checked on the exchange's own key page)
- [ ] Hyperliquid: an **API wallet** key, not the main wallet's; the key test passes
- [ ] The notional cap and rate limit are set to your account's size
- [ ] The risk manager's daily loss limit and floor are set and unit-tested
- [ ] Exchange-side stops are placed (watch for them on the exchange's open orders)
- [ ] A backup exists, and its password is stored safely
- [ ] Telegram delivery shows "arrived" for a test message
- [ ] Two weeks of paper trading match the backtests (Book 08)
:::

:::list Before every release
- [ ] All unit tests pass; the real-app tests pass (Book 07)
- [ ] `git grep` for anything key-shaped finds nothing (tokens, private keys, `.env`)
- [ ] The soak test shows no stall above 200 ms and level memory
- [ ] The start-up log shows every step with its time
- [ ] An upgrade keeps the user's keys, settings and strategies
:::

:::list Every month
- [ ] Rotate API keys; remove unused ones on the exchange
- [ ] Check Hyperliquid's list of authorised API wallets; revoke stale ones
- [ ] Make a fresh backup
- [ ] Read the log for repeated warnings
- [ ] Review each deployed strategy's health (Book 06)
:::

Next: Book 06, *Command & Control*.
