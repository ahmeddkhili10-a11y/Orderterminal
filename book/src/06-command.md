# The kitchen

<p class="lead">This book is a cookbook. Each recipe solves one problem of running a trading terminal you are not sitting in front of: getting trade cards with charts on your phone, checking in daily, warning you the moment something stops, letting you pause or stop everything from the bus, and offering proven strategies with a Deploy button. Every recipe gives the problem, the ingredients, the method (with the real code) and the result.</p>

## What you will cook

| # | Recipe | You get |
|---|---|---|
| 1 | A bot and your chat | A private line to your phone |
| 2 | A message that always arrives | Formatting that can never block delivery |
| 3 | One design for every message | Cards that read the same way every time |
| 4 | A trade card with a chart | The setup, managed and result messages, each with a picture |
| 5 | Commands from your chat only | /positions, /pause, /resume |
| 6 | Dangerous commands that ask first | /stop and /startswarm behind a tap |
| 7 | Buttons that work once | Deploy and Apply buttons that cannot fire twice |
| 8 | Deploy from your phone | /stars and /teams with Deploy buttons |
| 9 | The background engine | A loop that looks after things once a minute |
| 10 | The daily check-in | "Still alive" at the hour you choose |
| 11 | Warnings and all-clears | A message the moment something stops, and when it is back |
| 12 | Back after a gap | Restart, wake and crash reports |
| 13 | Strategy health and the automatic pause | Resume or Retire buttons when a strategy goes wrong |
| 14 | The monthly re-tuner | Apply or Keep buttons for steadier settings |
| 15 | The weekly report card | A week in one message |
| 16 | Did it arrive? | Delivery records on screen |
| 17 | A quiet phone | Only what matters, once |
| 18 | The journal and the tax export | Every trade, and a year's trades for the tax office |
| 19 | The journal on your phone | /journal: your P&L and trades as an interactive picture |

:::why The rule behind every recipe
The phone is where you find out what your money is doing when you are not at the screen. So silence must always mean "all is well", never "the messages broke". Recipes 2, 11 and 16 exist for that rule alone.
:::

@@fig telegram-away.jpg | The Telegram panel: the bot, the chat, which messages go out, and the last delivery's result.

# Recipe 1 · A bot and your chat

:::recipe A private line to your phone
**Ingredients:** a Telegram account; the BotFather bot inside Telegram.

**Method:**
1. In Telegram, open **@BotFather**, send `/newbot`, choose a name and a username ending in `bot`. You get a **token** (`123456:ABC…`). Treat it like a password: anyone with it can send as your bot and read what is sent to it.
2. In the terminal, save the token in the vault (Keys → Telegram), never in a file.
3. Open your new bot in Telegram and send it `/start`.
4. In the terminal, press **Detect chat**. It calls `getUpdates` and reads the chat id of the most recent message: yours.
5. Send a test message.

**Result:** a bot that talks only to you. Every later recipe checks the chat id, so messages from anyone else are ignored.
:::

@@code src/shared/telegram.ts | export async function tgApi | 12

# Recipe 2 · A message that always arrives

:::recipe Formatting must never block delivery
**Problem:** Telegram's HTML mode refuses a message with an unclosed tag or a stray `<`, and the whole message is lost.

**Method:** check the HTML first; if Telegram would refuse it, or does refuse it, send the same words as plain text:
:::

@@code src/shared/telegram.ts | export async function tgSend( | 11

Long messages (over 4,096 characters) are split at line ends, never inside a tag. A table, quote or bold run that spans a split is closed at the end of one part and opened again at the start of the next, so every part is valid on its own.

:::pitfall
Escape everything you did not write yourself: coin names, error messages, strategy names. A coin called `<SCAM>` would otherwise break the message. Every helper that takes text escapes it, and every helper that takes HTML says so in its name or comment.
:::

# Recipe 3 · One design for every message

:::recipe A card
**Ingredients:** five helpers. `head` is the headline (an icon, a bold title, an optional second line); `section` is a bold heading and its lines; `table` lines numbers up in a monospaced block about 32 characters wide, to fit a phone; `note` is a quiet italic line; `fine` folds the fine print away in an expandable quote.

**Method:** build every message as `card([head(…), section(…), table(…), fine(…)])`.
:::

@@code src/shared/tgcard.ts | export function table( | 14

Every message then reads the same way: **what happened**, **the numbers**, **what it means**, **what to do**. The numbers use the same formatters everywhere (`+1.2%`, `−$3.40`, `+0.85R`), so a glance is enough.

# Recipe 4 · A trade card with a chart

:::recipe Three messages per trade, each with a picture
**Ingredients:** the swarm's three moments of a trade; the candles it trades on; a canvas.

**Method:**
1. The swarm (desktop process) emits a `notify` event at each moment: **setup**, **manage** and **result**, with the position, the candles (1-minute or hourly), the value area and the account.
2. The window draws a chart card on an off-screen canvas: the candles, the entry, stop and target lines, the value area, and the outcome in green or red.
3. `canvas.toBlob('image/png')` gives the picture. It goes back to the desktop process (which holds the bot token) and out through `sendPhoto`.
4. The caption is the card's HTML if it fits Telegram's 1,024-character caption limit, or a short caption with the full card sent as a second message.
:::

| Message | Says |
|---|---|
| **Setup** | What it is taking, where, why, what it can make, risking how much, and the council's votes |
| **Managing** | The decisions since: break-even, trails, holding and why |
| **Result** | Profit in green or loss in red, the breakdown (fees, funding, slippage) and the reasoning |

:::tip Why draw in the window
The window already has the canvas and the chart code. Drawing in the desktop process would mean a second charting library in Node. The desktop process asks, the window draws, and the token never leaves the desktop process.
:::

# Recipe 5 · Commands from your chat only

:::recipe A poller that listens to one person
**Method:** poll `getUpdates` with a moving **offset** (the last update id + 1), so each update is handled once. Ignore any message whose chat id is not yours, before reading it.
:::

@@code src/shared/telegram.ts | async handle(updates: any[]): Promise<string[]> { | 30

| Command | Does |
|---|---|
| `/positions` (`/pos`) | The account and every open trade: entry, now, profit or loss in $ and R, stop, target |
| `/journal` (`/pnl`) | The trade journal as a picture: net P&L, win rate, equity curve, day by day, and a page of trades with their sizes, profits in green and losses in red. Buttons switch the period (today, 7 days, 30 days, all), paper or live, and page through older trades, redrawing the same message |
| `/pause` | No new trades; open ones are still managed to their stops and targets |
| `/resume` | New trades again |
| `/stop` | Close everything at market and stop the swarm and the bots. **Asks first** |
| `/startswarm` | Start the crypto swarm in the mode it is set to. **Asks first** |
| `/stars`, `/teams` | Proven strategies and teams, with Deploy buttons |
| `/price`, `/status`, `/wallet` | The main instrument, feeds and funding, the swarm wallet (an opt-in setting) |
| `/help` | The list |

# Recipe 6 · Dangerous commands that ask first

:::recipe A confirmation that works once, for ten minutes
**Method:** for `/stop` and `/startswarm`, do not act. Create a random one-time token, store it with the action and the time, and reply with **Confirm** and **Cancel** buttons carrying the token. On a tap, look the token up: act only if it exists, matches the action and is under ten minutes old, then delete it.
:::

@@code electron/care/remote.mjs | ask(action) { | 8

:::why
A command typed by mistake, or a message replayed from an old chat, cannot stop or start trading. A token is single-use and short-lived, so a stale button does nothing.
:::

# Recipe 7 · Buttons that work once

:::recipe Inline buttons
**Ingredients:** `sendMessage` with `reply_markup.inline_keyboard`; `callback_data` (at most **64 bytes**) naming the action and a short id.

**Method:**
1. Send the offer with its buttons.
2. On a tap (`callback_query`), check that it came from your chat.
3. Answer the tap (`answerCallbackQuery`) so the spinner stops.
4. **Remove the buttons** from the message (`editMessageReplyMarkup` with an empty keyboard), so a second tap cannot deploy twice.
5. Reply with what happened.
:::

# Recipe 8 · Deploy from your phone

:::recipe Offers of proven strategies
**When:** the edge finder has a **ready team** (every member a proven edge, and the team strong together) or a **star** (proven and over 200 % a year, scaled as Book 03 explains).

**The message:** the team's or strategy's numbers, its rules in words, and three buttons:

`✅ Deploy · council decides`   `✅ Deploy · trade as tested`   `✖ Not now`

**Rules:**
- Nothing is deployed until you tap. The decision stays yours.
- Taps are only taken from your own chat. Each offer works once and lapses after three days.
- **At the moment of the tap** the strategy is checked again. If any member is no longer a proven edge, nothing is deployed, and the reply says why.
- A deployed strategy starts **on probation** at ¼ size.
- `/teams` and `/stars` list the whole pool, each with the same buttons.
:::

# Recipe 9 · The background engine

:::recipe A loop that looks after things
**Method:** in the desktop process (not the window, so it runs whichever screen is open), a timer runs once a minute. Each tick decides what is due: the daily check-in, warnings, all-clears, health checks, the weekly report, offers. It sends only after the terminal has been unlocked in this session, through the bot chosen on the Telegram panel.
:::

@@code electron/care/care.mjs | export const CARE_DEFAULTS | 1

:::incident The bot that was never passed on
The background engine was once given the chosen bot only when "answer commands" was ticked, so with it unticked every check-in and warning went nowhere, silently. The bot choice is now synced to the background engine at start and on every change. Book 05, incident 4.
:::

# Recipe 10 · The daily check-in

:::recipe "Still alive"
**When:** once a day, at the hour you choose (08:00 by default), on the first tick after that hour.

**Says:** the swarm's state (running, paused, stopped) and mode; the account and today's result; open trades; the edge finder's progress and any new proven strategies; deployed strategies' health; anything that needs you.

**Why:** if it does not arrive, something is wrong. The silence is information.
:::

# Recipe 11 · Warnings and all-clears

:::recipe The moment something stops
**Watch:** the swarm (stopped unexpectedly), each price feed (no data), the edge finder (stopped or stalled), the window (not responding).

**Method:** each tick, list the problems. A **new** problem sends a warning naming it in plain words. A problem that **clears** sends an all-clear with how long it lasted. A problem that persists is not repeated every minute.

**Result:** two messages per incident, never a flood.
:::

# Recipe 12 · Back after a gap

:::recipe Restart, wake and crash messages
- **Restarted:** when the terminal starts again after being closed or the computer was off, it says for how long it was away.
- **Woke up:** when the laptop slept despite stay-awake (lid closed, battery, an update), it says when it slept and for how long.
- **Crashed:** a crash marker found at start sends the crash report and the last errors from the log, once unlocked. A planned restart is not reported as a crash.
:::

# Recipe 13 · Strategy health and the automatic pause

:::recipe Is each deployed strategy still doing what its test said?
**Method:** every 30 minutes, compare each deployed strategy's live trades (paper and real) since deployment with what its test promised: win rate, average trade, pace.

| State | Means | Action |
|---|---|---|
| Too early | fewer than 8 trades | wait |
| On track | nothing worrying | probation ends once enough trades match |
| Behind | worse than tested by more than luck usually explains | back to ¼ size; watch it |
| Stopped | losing, or winning far less often than tested, with evidence | **paused** (no new trades, open ones managed) and you are asked |
| Quiet | no trades for much longer than the test says is normal | a note |

**The ask:** a card with its live record against its test, and two buttons: **Resume** and **Retire**. The terminal never retires a strategy by itself. That decision is yours.
:::

# Recipe 14 · The monthly re-tuner

:::recipe Steadier settings, offered, never forced
Once a month for each deployed strategy (one at a time, only while the lab is idle), its settings are checked again on the latest candles in the lab's worker. The choice is the **centre of a stable area**, never the single best peak. It is offered only if it also beats the current settings on the newest 15 % of candles, which neither version was chosen on.

**The offer:** old and new settings side by side, with their results, and **Apply** or **Keep**. Applied settings start on probation (¼ size).
:::

# Recipe 15 · The weekly report card

:::recipe A week in one message
**When:** weekly, on the day and hour you choose (Sunday 18:00 by default).

**Says:** the week's result in $ and %, the trades and win rate, the best and worst trade, each agent and each deployed strategy, measured costs (slippage and fees from real fills), the edge finder's new survivors and proven strategies, and anything to look at.
:::

# Recipe 16 · Did it arrive?

:::recipe Delivery records
**Method:** every message (the background engine's, the swarm's trade cards, offers, replies) passes through one function that records the outcome: sent, or failed with the reason in plain words.

| Telegram says | Shown as |
|---|---|
| 401 Unauthorized | The bot token was revoked or mistyped: make a new one in BotFather |
| 400 chat not found | The chat changed: send /start to the bot and press Detect chat |
| 403 bot was blocked | You blocked the bot in Telegram: unblock it |
| network error | Telegram could not be reached from this computer |

The Telegram panel's last line shows the latest outcome. The terminal does not go quiet without saying why.
:::

@@code electron/care/delivery.mjs | export function plainWhy( | 12

# Recipe 17 · A quiet phone

:::recipe Only what matters, once
- **Dedupe:** the same setup in the same direction is announced at most once per quiet period (15 minutes). Its "let go" line only follows a "watching" that was announced.
- **Rate-limited notes:** repeated warnings use a "say once per period" helper (`sayOnce(key, …, period)`).
- **Log, not phone:** "watching" and "let go" lines from the order-flow bots stay in the bot's log; the phone gets entries, the moment a trade is safe, exits with results, a bot stopping, and failures.
- **Switches:** each kind of message (daily, weekly, warnings, health, offers, wake notices) can be turned off on its own.
:::

# Recipe 18 · The journal and the tax export

:::recipe Every trade, kept for good
The swarm keeps only its last few hundred positions. The **journal** keeps every finished trade from every source (the swarm's agents, deployed strategies, the order-flow bots, the Luno lane) in one permanent table, with why it was taken, how it went, what it really cost, and your own notes. The weekly report, the health checks, the measured costs and the tax export all read from it.
:::

@@fig journal.jpg | The trade journal: every trade with its reasoning, costs and your notes.

:::recipe A tax year in a spreadsheet (South Africa as the worked example)
**Method:** export a year's **live** trades as CSV, each profit, loss and fee also in rands, converted at the dollar's rate on the day the trade closed, with a summary at the end. South Africa's tax year runs from 1 March to the end of February (the "2026 tax year" is 1 March 2025 to 28 February 2026); dates are in South African time. Paper trades are left out.

**Note:** this is a record for you and your tax practitioner, not tax advice. Adapt the year boundaries, time zone and currency to where you live.
:::

# Recipe 19 · The journal on your phone

:::recipe /journal: a dashboard in a chat
**Problem:** "How am I doing?" deserves better than a wall of text on a phone.

**Method:**
1. **Pure numbers first.** A function turns journal rows into the statistics: net P&L, win rate, profit factor, average win and loss, average and largest position size, best and worst trade, deepest drawdown, the current streak, the equity curve, day-by-day results. Dollar trades and rand trades are kept apart.
2. **A card as a static page.** The same function writes a self-contained HTML page (1080 × 1440): the net P&L in green or red, a win-rate ring, eight tiles, the equity curve (green above zero, red below), day-by-day bars, and six trades per page with a size bar each and the result in green or red.
3. **Drawn off screen, in strips.** The desktop process loads the page into a hidden, script-free window and captures it. A window cannot be taller than the screen (a laptop's is often 768 or 1080 pixels), so the card is captured in 480-pixel strips and joined (raw bitmaps stacked, encoded once). Give the page's root a solid background, or each strip restarts the gradient.
4. **Buttons that redraw.** The buttons carry the view's state in their data (`jn:7d:live:1`, well under 64 bytes). A tap answers with `editMessageMedia`: the same message gets a new picture, caption and buttons. Unlike Deploy buttons, these stay.
5. **Fallbacks.** If the picture cannot be drawn, the caption still goes. If the message is too old to edit, the view arrives as a new message.
:::

@@code electron/care/journalShot.mjs | export async function renderCardPng( | 30

## Checklist: command and control is done when…

:::list
- [ ] A test message shows "arrived" on the panel
- [ ] A broken token or chat shows the reason on the panel, not silence
- [ ] /pause, /resume and /positions work from your phone; /stop and /startswarm ask first
- [ ] Buttons disappear once tapped
- [ ] Stopping a feed sends one warning and one all-clear
- [ ] The daily check-in arrives at the hour you chose
- [ ] A crash (kill the process) is reported at the next unlock
:::

Next: Book 07, *Ship It*.
