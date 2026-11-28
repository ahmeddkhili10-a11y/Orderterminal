# How this book works

<p class="lead">This book is a course. Each lesson builds one piece of the live data engine, from a single normalised trade to a liquidity heat map fed by several exchanges at once. Every lesson has the same four parts: the <b>goal</b>, the <b>build</b> (with the real code), a <b>checkpoint</b> that proves it works, and the <b>pitfalls</b> that cost real time.</p>

## The finished engine

<svg class="dia" viewBox="0 0 760 210" xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif">
<defs><marker id="b" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#2fd3ff"/></marker></defs>
<rect width="760" height="210" rx="12" fill="#0d1117"/>
<g font-size="11.5" fill="#e6edf3">
<rect x="18" y="30" width="120" height="150" rx="8" fill="#161b22" stroke="#30363d"/><text x="30" y="52" fill="#2fd3ff" font-weight="700">Exchanges</text>
<text x="30" y="76">Binance</text><text x="30" y="94">Bybit · OKX</text><text x="30" y="112">Coinbase · Kraken</text><text x="30" y="130">Hyperliquid</text><text x="30" y="148">Deribit · …</text><text x="30" y="166" fill="#8b949e">+ simulator</text>
<rect x="168" y="30" width="130" height="150" rx="8" fill="#161b22" stroke="#30363d"/><text x="180" y="52" fill="#2fd3ff" font-weight="700">Adapters</text>
<text x="180" y="76">ManagedSocket</text><text x="180" y="94">venue → model</text><text x="180" y="112">book sync</text><text x="180" y="130">REST stats poll</text><text x="180" y="148">klines, backfill</text>
<rect x="328" y="30" width="150" height="150" rx="8" fill="#161b22" stroke="#30363d"/><text x="340" y="52" fill="#2fd3ff" font-weight="700">Hub (one Feed each)</text>
<text x="340" y="76">TradeStore (columns)</text><text x="340" y="94">OrderBook (maps)</text><text x="340" y="112">liquidations ring</text><text x="340" y="130">OI · mids · stats</text><text x="340" y="148">heat-map recorder</text>
<rect x="508" y="30" width="232" height="150" rx="8" fill="#161b22" stroke="#30363d"/><text x="520" y="52" fill="#2fd3ff" font-weight="700">Panels (canvas, 30–60 fps)</text>
<text x="520" y="76">tape · DOM ladder · depth</text><text x="520" y="94">footprint · CVD · profile</text><text x="520" y="112">liquidity heat map</text><text x="520" y="130">liquidations · whales</text><text x="520" y="148">monitor · heat map · stats</text>
</g>
<line x1="140" y1="105" x2="166" y2="105" stroke="#2fd3ff" stroke-width="2" marker-end="url(#b)"/><line x1="300" y1="105" x2="326" y2="105" stroke="#2fd3ff" stroke-width="2" marker-end="url(#b)"/><line x1="480" y1="105" x2="506" y2="105" stroke="#2fd3ff" stroke-width="2" marker-end="url(#b)"/>
</svg>

Data flows one way. Exchanges speak their own dialects; **adapters** translate each into one shared model; the **hub** keeps exactly one live **feed** per venue and symbol, however many panels read it; **panels** draw from the feed on a canvas, at their own frame rate, without ever touching a socket.

@@fig orderflow.jpg | The finished engine at work: the order-flow workspace with a footprint chart, DOM ladder, tape and cumulative delta, all fed by the same shared feeds.

## The lessons

| # | Lesson | You will have… |
|---|---|---|
| 1 | One model for every exchange | Types every adapter speaks |
| 2 | The adapter contract | An interface any venue can implement |
| 3 | A socket that never gives up | Reconnect, keepalive, stale detection |
| 4 | Your first live venue | Binance trades on screen |
| 5 | An exact order book | Snapshot-plus-delta sync with gap detection |
| 6 | The order book model | Price levels, tick buckets, sorted views |
| 7 | Millions of trades in memory | A columnar trade store |
| 8 | The hub | One shared, reference-counted feed per market |
| 9 | Drawing at 60 frames a second | A canvas hook with pixel budgets |
| 10 | The tape, big prints and liquidations | Rolling rings and filters |
| 11 | The footprint chart | Bid × ask per price, imbalances, stacked zones |
| 12 | Volume profile and value area | POC, VAH, VAL, rolling profiles |
| 13 | Delta, CVD and the DOM ladder | Who is aggressive, cumulatively |
| 14 | The liquidity heat map | Resting orders over time |
| 15 | More venues and composite books | Nine venues, merged books |
| 16 | Beyond the socket | Funding, open interest, long/short |
| 17 | The simulator | A full market offline, for building and tests |
| 18 | History and recording | Backfill, local recording, your own history server |
| 19 | Market-wide boards | Monitor and a heat map that fills any shape |

# Lesson 1 · One model for every exchange

:::goal
Define the shapes every part of the terminal will speak, so a footprint chart never needs to know whether a trade came from Binance or Kraken.
:::

## The rules of the model

- **Quantities are in base-asset units.** One trade of 0.5 BTC is `qty: 0.5`, whether the venue reports contracts, lots or quote currency. OKX, for example, reports contracts, and its adapter multiplies by each instrument's contract value.
- **Times are epoch milliseconds**, from the exchange's own timestamp when it sends one.
- **A trade's side is the aggressor's.** `buy` means a taker lifted the ask. That is what order flow is about.
- **A liquidation's side is the position's.** A liquidated *long* is a forced *sell*.

@@code src/core/types.ts | export interface Trade { | 34

:::why
Everything above the adapters, including the hub, every panel, the bots and the swarm, is written once against this model. A new exchange is one adapter file, and nothing else changes.
:::

:::pitfall
- Mixing contract counts with coin units makes a footprint's volumes wrong by a factor of 10 or 100 on some venues, and nothing crashes. Normalise in the adapter, always.
- Using your computer's clock for trade times shifts candles when the clock drifts. Use the exchange's time.
:::

# Lesson 2 · The adapter contract

:::goal
One interface that every venue implements, from live streams to candles to history.
:::

@@code src/exchanges/adapter.ts | export interface MarketHandlers { | 46

A venue adapter has to do only two things well: `connect(symbol, handlers)` streams live data into the handlers, and `fetchKlines` returns candles. Everything else is optional and declared as such (`pollStats?`, `backfillTrades?`), so the panels check before they offer a feature a venue cannot give.

:::adr Callbacks, not an event emitter
**Chosen:** the adapter calls plain handler functions (`onTrades`, `onBook`, …).

**Why:** hundreds of messages a second pass through here. Plain calls are the cheapest dispatch there is, and the hub is the only listener. `onFrame` is called for every frame so the hub can measure the message rate and latency without parsing.
:::

:::check
Write a fake adapter that calls `onTrades` with three trades on a timer. Your hub (Lesson 8) and a tape panel (Lesson 10) should show them, with no real exchange involved.
:::

# Lesson 3 · A socket that never gives up

:::goal
A WebSocket wrapper that reconnects with back-off, keeps the connection alive, and notices a feed that has silently stopped.
:::

## Back-off with jitter

@@code src/exchanges/ws.ts | private scheduleReconnect() | 5

Each failed attempt doubles the wait (0.5 s, 1 s, 2 s, …) up to 30 seconds, plus up to 250 ms of randomness. The randomness matters: after a network blip, a dozen feeds reconnecting at the same instant can trip an exchange's connection limit.

## Stale detection

A connection can stay "open" while no data arrives: a half-dead proxy, a server that stopped publishing. The socket watches the time of the last message and closes the connection itself if it goes quiet for too long:

@@code src/exchanges/ws.ts | if (this.opts.staleMs) { | 9

:::pitfall Things that bite
- **Pong frames parsed as JSON.** Some venues answer pings with plain text (`pong`). `isPong` skips them before `JSON.parse`.
- **Reconnecting after the user closed the panel.** `closedByUser` stops the loop; otherwise a closed chart keeps a socket alive forever.
- **Subscriptions sent once.** Send them in `onOpen`, which runs on every reconnect, not just the first.
:::

:::check
Start a feed, then turn your Wi-Fi off for 20 seconds and on again. The status chip should go from *open* to *error: stale feed* to *connecting* and back to *open*, and the tape should continue.
:::

# Lesson 4 · Your first live venue

:::goal
Live Binance trades flowing into the model.
:::

:::build
1. Open `wss://fstream.binance.com/stream?streams=btcusdt@aggTrade` for futures (or the spot endpoint) through `ManagedSocket`, with `staleMs: 30_000`.
2. For each `aggTrade` message, emit `{ venue, price: +p, qty: +q, side: m ? 'sell' : 'buy', time: T }`. The `m` flag means "the buyer was the maker", so the taker sold.
3. Batch trades that arrive in the same frame into one `onTrades` call.
4. Call `onFrame(E)` with the event time, to measure latency.
5. Report every state change through `onStatus`.
:::

:::pitfall The `m` flag
Binance's `m` is "is the buyer the market maker?". When it is true, the aggressor is the **seller**. Getting this backwards inverts every delta in the terminal, and the charts look perfectly plausible while saying the opposite of the truth. Check against a big visible market order.
:::

# Lesson 5 · An exact order book

:::goal
A local order book that matches the exchange's exactly, kept from one snapshot plus a stream of changes, and that knows when it has fallen out of step.
:::

## The method

Exchanges send the book as **deltas**, the changes since the last message. To start, you need a **snapshot** from the REST API, and the two must be stitched together precisely:

1. Open the delta stream first and **buffer** its events.
2. Fetch the snapshot. It carries `lastUpdateId`.
3. Drop buffered events older than the snapshot. The first event kept must straddle it.
4. Apply the rest in order. Every later event must continue exactly from the previous one. On Binance futures, `pu` equals the previous `u`; on spot, `U` equals the previous `u + 1`.
5. On any gap, throw the book away and start again from step 1.

@@code src/exchanges/binance.ts | export class BinanceDepthSync { | 64

:::why
A book that misses one delta is wrong forever after: a wall that was pulled stays on your screen, and a spread can appear crossed. Without sequence checks you would never know. With them, a gap costs one quick resync.
:::

:::pitfall
- **Fetching the snapshot before opening the stream** loses the events in between. Open the stream first, and give it a moment to buffer.
- **A snapshot that fails once and is never retried.** The book then stays empty. Retry with back-off, and show "snapshot failed — retrying" in the status.
- **Resetting on status changes.** Going *open* clears the book, so report the snapshot's status before you apply it.
:::

# Lesson 6 · The order book model

:::goal
A book structure that applies updates cheaply and gives sorted views only when a panel asks for them.
:::

@@code src/core/orderbook.ts | export class OrderBook { | 26

Two `Map`s from price to size. An update is a handful of `set`/`delete` calls; sorting happens lazily and is cached until the next change (`version` tells consumers whether anything moved).

## Tick buckets

Panels group prices onto a tick grid (1, 5, 10, 50 dollars). Grouping must round the right way, or bids and asks can land on the same level:

@@code src/core/orderbook.ts | export function bucket( | 6

Bids floor, asks ceil. A bid at 100.4 on a $1 grid is shown at 100, an ask at 100.4 at 101, so the spread never closes visually. `decimalsOf` removes floating-point noise (`0.30000000000000004`) from grid prices.

# Lesson 7 · Millions of trades in memory

:::goal
Keep up to two million trades per market with almost no garbage-collection pauses.
:::

@@code src/core/tradeStore.ts | /** | 30

## Why columns

An array of two million `{price, qty, side, time}` objects costs roughly 100 MB and keeps the garbage collector busy. Four typed arrays hold the same data in about 50 MB and are invisible to it. Panels read trades by **absolute sequence number** (`start`, `end`), so each panel processes only what is new since it last looked: a footprint chart touches each trade once, not once per frame.

:::adr Absolute indices and a generation counter
**Chosen:** trades are addressed by an absolute index that keeps counting as old trades are dropped. When history is *prepended* (a backfill) or the store is cleared, `generation` changes.

**Why:** a consumer stores "I have processed up to index 1,204,331". If the store dropped old trades and renumbered, every consumer would need telling. With absolute indices, they don't. A generation change says "rebuild from scratch", the one case where incremental work is wrong.
:::

# Lesson 8 · The hub

:::goal
One feed per venue and symbol, shared by every panel, opened on first use and closed when nobody reads it.
:::

@@code src/market/hub.ts | /** Fixed-capacity ring of objects | 46

A **Feed** owns everything about one live market: its trade store, its book, rings of liquidations, open interest and mid prices, its statistics and its status (message rate, last message). The hub counts references: a panel that mounts asks for a feed (`refs++`), and one that unmounts releases it. When the count reaches zero, the socket closes after a short grace period, so flicking between tabs does not reconnect.

:::field What sharing bought
A busy layout shows BTC in a footprint chart, a DOM ladder, a tape, a CVD chart and a liquidity heat map, five panels. Without the hub that is five sockets, five order books and five copies of the trades. With it, one. Popped-out windows have their own hub (they are separate pages), which is why a pop-out briefly says "connecting" when it opens.
:::

## The `Ring`

`Ring` keeps the newest `cap` items and trims in batches (when 20 % over), not one at a time. Trimming one element per push is the same mistake that made the Micro agent slow in Book 07's case file, and the batch is the fix.

# Lesson 9 · Drawing at 60 frames a second

:::goal
A canvas hook that sizes itself, scales for high-density screens without blowing up memory, and only redraws as often as it needs to.
:::

The terminal's `useCanvas(draw, fps)` hook does four things:

1. **Sizes the canvas to its container**, watching for resizes.
2. **Scales for the screen's pixel density**, but caps the total pixel count. A 4K screen at 2× density would otherwise make one heat map a 30-megapixel canvas:

@@code src/ui/canvas.tsx | const nd = Math.max(1, Math.min(maxDpr | 1

3. **Draws at the panel's own rate** (`fps`, usually 30), and every frame for a moment after the mouse moves, so crosshairs feel instant while idle panels stay cheap.
4. **Stops entirely when the panel is hidden** (Book 01, "hidden panels pause").

:::tip Canvas habits that keep 60 fps
- Pre-build colour lookup tables (a 256-entry ramp per palette) instead of computing colours per cell.
- Reuse `Intl` number formatters. Creating one is slow, and prices are formatted thousands of times a second (`src/core/format.ts` keeps one).
- Batch `fillRect` calls by colour; change `fillStyle` as rarely as possible.
- Never call `measureText` in a loop. Cache widths for fixed-width fonts.
:::

# Lesson 10 · The tape, big prints and liquidations

:::goal
A trade tape that stays readable at hundreds of trades a second, plus filtered views of what matters: whale prints and forced orders.
:::

:::build
1. **Tape:** read the feed's trade store from your last index to `end`; aggregate trades within the same millisecond and side into one row; draw the newest rows on a canvas, coloured by side, sized by notional.
2. **Big prints (whales):** keep a ring of trades whose notional value exceeds a threshold (say $100k), collected from app start by a background collector, not by the panel, so they are there when you open the panel.
3. **Liquidations:** each venue's forced-order stream (Binance `forceOrder`, Bybit `liquidation`, OKX, Hyperliquid) into the feed's liquidation ring; draw them as a tape and as bubbles on the charts, sized by value.
4. **Windows:** offer 5 m / 15 m / 1 h views computed from the rings (count, buy and sell value, largest).
:::

:::pitfall
Panels that only start collecting when opened show nothing for the first minutes. Collect big prints and liquidations from start-up (`src/market/collectors.ts`), independent of which panels are mounted.
:::

# Lesson 11 · The footprint chart

:::goal
Candles split by price level into buy and sell volume, with diagonal imbalances and stacked zones: the order-flow trader's main chart.
:::

## Building candles incrementally

A `FootprintBuilder` reads the trade store from its last index, puts each trade into the current candle's price level (bucketed to the tick), and opens a new candle when the bar is full. Bars can be:

| Bar type | A new bar starts when… | Use |
|---|---|---|
| time | the clock passes the interval | the default |
| tick | N trades have printed | equal activity per bar |
| volume | N units have traded | equal volume per bar |
| range | the price range exceeds N ticks | equal movement per bar |

## Diagonal imbalances

Order-flow traders compare buying at a price with selling **one tick below** (and the reverse), because a buyer lifting the ask at P meets sellers who were hitting the bid one tick lower:

@@code src/core/footprint.ts | export function imbalances( | 37

Three or more imbalances in a row are a **stacked imbalance**, a zone where one side overwhelmed the other. The bots in Book 04 trade the retest of those zones.

:::exercise
A candle has buys of 120 at 100.5 and sells of 30 at 100.0 on a $0.5 tick. Is 100.5 a buy imbalance at a 3:1 ratio?
:::

:::answer
Yes. The comparison is buys at 100.5 against sells one tick lower, at 100.0: 120 / 30 = 4, which is at least 3. The price is also above the candle's low, so the rule applies.
:::

# Lesson 12 · Volume profile and value area

:::goal
Where the volume traded: the point of control (POC) and the 70 % value area (VAH and VAL), the vocabulary of Auction Market Theory.
:::

@@code src/core/footprint.ts | export function valueArea( | 32

The classic method: start at the price with the most volume (the POC) and expand one level at a time toward whichever neighbour has more volume, until 70 % of the session's volume is enclosed. Its top is the value-area high and its bottom the value-area low.

A **rolling profile** (`src/core/rollingProfile.ts`) keeps the same numbers over a moving window (the last 30 or 60 minutes) by adding new trades and subtracting expired ones. The order-flow bots read value this way, second by second.

# Lesson 13 · Delta, CVD and the DOM ladder

:::goal
Measure aggression: delta per bar, its running total (cumulative volume delta) and a price ladder showing traded volume and resting liquidity at each price.
:::

- **Delta** = aggressive buy volume − aggressive sell volume, over a bar.
- **CVD** is the running sum of delta. When price makes a new high and CVD does not, buyers are tiring: a divergence.
- **The DOM ladder** lists prices vertically. Beside each it shows the resting bids and asks (from the book), the volume traded there this session, and its delta. Clicking a price hands it to the order ticket.

:::pitfall
CVD from one venue is a partial story. Offer an aggregated CVD across the venues the user follows, and say on the chart which ones are in it.
:::

# Lesson 14 · The liquidity heat map

:::goal
Resting orders over time: horizontal bands where liquidity sits, with trades drawn over them, so walls appearing, holding and being pulled are visible.
:::

## Recording snapshots

@@code src/core/heatmap.ts | export class HeatmapRecorder { | 56

Every 500 ms the recorder takes the book (or several books summed, for a composite view), keeps only the levels within ±4 % of the mid, groups them onto a price grid, and stores them as interleaved `Float32Array`s: price, size, price, size. Two hours of snapshots fit in a few megabytes.

## Drawing it

- **Colour scale:** map each cell's size against the 97th percentile of recent sizes, not the maximum. One giant wall would otherwise make everything else black.
- **Ramps:** pre-built 256-entry colour tables (dark blue → cyan → yellow → white).
- **Trades on top:** circles at their price and time, sized by notional, coloured by side.

:::field Pop-outs inherit the recording
Version 1.5 fixed a pop-out heat map that opened blank: it was a new page with no history. Now a popped-out heat map asks the main window (through the desktop process) for its recorded snapshots and starts from them.
:::

# Lesson 15 · More venues and composite books

:::goal
Add the other exchanges, handle their quirks, and merge several books into one composite view.
:::

| Venue | Quirk to handle |
|---|---|
| Binance (spot, futures) | Snapshot + delta sync (Lesson 5); `m` flag inverted (Lesson 4) |
| Bybit | Snapshot and deltas on one stream; sequence `u` must continue |
| OKX | Sizes in **contracts**: multiply by each instrument's contract value, fetched lazily and cached; checksum available |
| Coinbase | Level-2 channel needs batching; product ids like `BTC-USD` |
| Kraken | v2 books must be **truncated** to the subscribed depth after every update, or they grow stale levels |
| Bitfinex | Channel ids, heartbeat frames to skip |
| Bitget | Symbols with suffixes; ping as plain text |
| Hyperliquid | Coins named plainly (`BTC`); book as full levels per message; perpetual funding hourly |
| Deribit | Options: parse names like `BTC-27DEC24-100000-C` (expiry 08:00 UTC) for the options-flow panel |
| CCXT | Any other exchange, through the desktop process |

## Merging books

A composite book sums sizes from several venues on a common tick grid. Bids are floored and asks ceiled onto the grid, as in Lesson 6, so venues with different tick sizes line up. Mark each venue's contribution, so a wall that is really on one exchange is not mistaken for market-wide liquidity.

:::pitfall
Prices from different venues differ by a few dollars (different quote currencies, funding, latency). A composite of USDT and USD books shifts levels. Compose venues that share a quote currency, or say clearly that you mixed them.
:::

# Lesson 16 · Beyond the socket

:::goal
The numbers that are not on the trade stream: open interest, funding, long/short ratios and 24-hour statistics.
:::

Each adapter's optional `pollStats(symbol)` fetches these over REST on a timer (every 10–30 seconds, respecting rate limits). The feed merges them into its `stats` and appends open interest to a ring, so charts can draw its history. The funding monitor shows each venue's rate as an annual percentage. The swarm's Crowd agent (Book 04) reads the same numbers to spot a crowded trade.

:::tip
One ticker poll per venue every 15 seconds serves every market-wide board (Monitor, Heat map, Movers) at once. `src/pro/data.ts` keeps that cache, so a dozen panels never ask the exchange a dozen times.
:::

# Lesson 17 · The simulator

:::goal
A complete, self-consistent fake market for offline development, screenshots and automated tests.
:::

@@code src/exchanges/simulator.ts | /** | 7

The simulator is a venue like any other (`venue: 'sim'`). Its price is a random walk; its book has walls that aggressive flow eats into; it produces liquidations and funding; and a load multiplier (`?simLoad=8`) imitates several busy venues for performance tests. Its random numbers come from a seeded generator (`mulberry32`), so a test sees the same market every run.

:::why
Every screenshot in this bundle that is full of data was taken on the simulator. Every real-app test runs against it. You will build faster with it too: no network, no rate limits, the same market every time.
:::

# Lesson 18 · History and recording

:::goal
Charts that open with history already in them, from three sources.
:::

1. **Exchange backfill:** `backfillTrades(symbol, from, to)` pages through the venue's historical trades API, reporting progress, so a footprint chart opens with the last hours filled in.
2. **Local recording:** the desktop app records trades of the markets you follow into SQLite (`trades` table, indexed by venue, symbol and time) and keeps them for a chosen number of days. A database worker deletes old ones in small chunks (Book 01) and serves history to charts as typed columns, a page at a time.
3. **Your own history server:** `server/history-server.mjs` is a small zero-dependency Node service. It ingests trades and liquidations from exchange WebSockets into a columnar in-memory store, persists them, and serves them over a simple HTTP protocol (`/v1/trades`, `/v1/liquidations`). The terminal's "Custom (BYOD)" history source reads from it. Run it on a small cloud machine and your charts have months of tick history.

```bash
node server/history-server.mjs --exchange binancef --symbols BTCUSDT,ETHUSDT
# GET /health   GET /v1/info   GET /v1/trades?exchange&symbol&start_ms&end_ms
```

# Lesson 19 · Market-wide boards

:::goal
Screens about the whole market: a dense quote board and a heat map whose tiles fill any panel shape.
:::

## A treemap that fills any shape

Version 1.5 replaced fixed tile grids with a **squarified treemap** (Bruls, Huizing and van Wijk, 2000): each coin's tile has an area in proportion to its volume and is kept as close to square as the panel's shape allows. The panel can be a thin strip or a full screen, and it is always exactly filled.

@@code src/pro/treemap.ts | export function squarify( | 40

The method lays tiles in rows along the shorter side of the remaining rectangle, adding a tile to the row while that makes the row's worst aspect ratio better, and starting a new row when it would make it worse.

@@fig markets.jpg | The professional terminal's market screens: the quote board, the heat map, correlations and volatility, all from one shared ticker poll per venue.

## Checklist: the data engine is done when…

:::list
- [ ] Every venue's trades and books arrive in the shared model, in base units and exchange time
- [ ] Books resync by themselves after a gap, and the status says so
- [ ] Ten panels on one market open one socket
- [ ] The terminal holds 60 fps with a footprint, a heat map and a DOM ladder open on a busy market
- [ ] Hidden panels use no CPU
- [ ] The simulator runs everything offline, with the same market every run
- [ ] Charts open with history (backfill, recording or your own server)
:::

Next: Book 03, *The Quant Lab*, where this data becomes evidence.
