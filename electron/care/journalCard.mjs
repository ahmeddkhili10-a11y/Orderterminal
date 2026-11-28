// /journal on Telegram: the trade journal as a picture. Your P&L, win rate, an equity curve, every
// trade's result as a bar, and a page of trades (each with its position size, profit in green or
// loss in red), with buttons under it to change the period, paper or live, and the page. Tapping a
// button redraws the same message in place.
//
// Pure: rows in, { image (a self-contained HTML page the desktop process draws to a PNG), caption
// (Telegram HTML), keyboard } out, so every number and word is tested as written.

export const PERIODS = {
  today: { label: 'Today', short: 'Today' },
  '7d': { label: 'Last 7 days', short: '7 days', ms: 7 * 86_400_000 },
  '30d': { label: 'Last 30 days', short: '30 days', ms: 30 * 86_400_000 },
  all: { label: 'All time', short: 'All' },
};
export const MODES = { live: 'Live', paper: 'Paper', both: 'Live + paper' };
/** trades on one page of the picture */
export const PAGE = 6;

const isZar = (q) => String(q ?? '').toUpperCase() === 'ZAR';
const ok = (x) => typeof x === 'number' && Number.isFinite(x);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** the buttons' state: "jn:<period>:<mode>:<page>" (well under Telegram's 64 bytes) */
export function jnState(data, fallbackMode = 'live') {
  const [, p, m, g] = String(data ?? '').split(':');
  return { period: PERIODS[p] ? p : '30d', mode: MODES[m] ? m : fallbackMode, page: Math.max(0, Math.floor(Number(g) || 0)) };
}
export const jnData = (s) => `jn:${s.period}:${s.mode}:${s.page}`;

/** money as people read it: +$1,234.56 / −$8.40 (rands for the Luno lane) */
export function money(v, zar = false, sign = true) {
  const a = Math.abs(v);
  const s = a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${sign ? (v > 0 ? '+' : v < 0 ? '−' : '') : v < 0 ? '−' : ''}${zar ? 'R' : '$'}${s}`;
}
const rText = (r) => (ok(r) ? `${r >= 0 ? '+' : '−'}${Math.abs(r).toFixed(2)}R` : '');
const pct = (x) => `${Math.round(x * 100)}%`;
const localDay = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const startOfDay = (t) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).replace(',', '');
const size = (r) => (ok(r.qty) && ok(r.entry) ? Math.abs(r.qty * r.entry) : null);

/** the rows a state shows: its period and mode, oldest first */
export function pick(rows, { period, mode }, now = Date.now()) {
  const P = PERIODS[period] ?? PERIODS['30d'];
  const from = period === 'today' ? startOfDay(now) : P.ms ? now - P.ms : 0;
  return rows.filter((r) => r.closed >= from && (mode === 'both' || r.mode === mode)).sort((a, b) => a.closed - b.closed);
}

/** everything the card says about a set of trades (dollar trades; rand trades are counted apart) */
export function journalStats(rows) {
  const usd = rows.filter((r) => !isZar(r.quote));
  const zar = rows.filter((r) => isZar(r.quote));
  const wins = usd.filter((r) => r.pnl > 0);
  const losses = usd.filter((r) => r.pnl < 0);
  const sum = (xs, f) => xs.reduce((a, x) => a + f(x), 0);
  const grossWin = sum(wins, (r) => r.pnl);
  const grossLoss = -sum(losses, (r) => r.pnl);
  const net = sum(usd, (r) => r.pnl);
  const rs = usd.filter((r) => ok(r.r));
  let cum = 0;
  let peak = 0;
  let maxDD = 0;
  const curve = usd.map((r) => {
    cum += r.pnl;
    peak = Math.max(peak, cum);
    maxDD = Math.max(maxDD, peak - cum);
    return { t: r.closed, v: cum, pnl: r.pnl };
  });
  let streak = 0;
  for (let i = usd.length - 1; i >= 0; i--) {
    const s = Math.sign(usd[i].pnl);
    if (!s) break;
    if (streak === 0 || Math.sign(streak) === s) streak += s;
    else break;
  }
  const byWho = new Map();
  for (const r of usd) {
    const k = r.who ?? r.source;
    const w = byWho.get(k) ?? { who: k, n: 0, wins: 0, pnl: 0 };
    w.n++;
    w.wins += r.pnl > 0 ? 1 : 0;
    w.pnl += r.pnl;
    byWho.set(k, w);
  }
  const days = new Map();
  for (const r of usd) days.set(localDay(r.closed), (days.get(localDay(r.closed)) ?? 0) + r.pnl);
  const sizes = usd.map(size).filter(ok);
  const best = usd.reduce((b, r) => (!b || r.pnl > b.pnl ? r : b), null);
  const worst = usd.reduce((b, r) => (!b || r.pnl < b.pnl ? r : b), null);
  return {
    trades: usd.length,
    wins: wins.length,
    losses: losses.length,
    winRate: wins.length + losses.length ? wins.length / (wins.length + losses.length) : null,
    net,
    totalR: rs.length ? sum(rs, (r) => r.r) : null,
    grossWin,
    grossLoss,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : null,
    avgWin: wins.length ? grossWin / wins.length : null,
    avgLoss: losses.length ? grossLoss / losses.length : null,
    fees: sum(usd, (r) => r.fees || 0),
    best: best && best.pnl > 0 ? best : null,
    worst: worst && worst.pnl < 0 ? worst : null,
    maxDD,
    streak,
    curve,
    days: [...days.entries()].map(([d, v]) => ({ d, v })),
    byWho: [...byWho.values()].sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl)),
    avgSize: sizes.length ? sizes.reduce((a, b) => a + b, 0) / sizes.length : null,
    maxSize: sizes.length ? Math.max(...sizes) : null,
    zar: zar.length ? { trades: zar.length, net: sum(zar, (r) => r.pnl), wins: zar.filter((r) => r.pnl > 0).length } : null,
  };
}

const UP = '#3ddc97';
const DOWN = '#ff5c6c';
const tone = (v) => (v > 0 ? UP : v < 0 ? DOWN : '#9aa3ae');

/** the equity curve: cumulative P&L, green above zero and red below, a dot per trade */
function equitySvg(curve, W, H) {
  if (!curve.length) return '';
  const vals = [0, ...curve.map((c) => c.v)];
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (hi - lo < 1e-9) (hi += 1), (lo -= 1);
  const pad = (hi - lo) * 0.12;
  lo -= pad;
  hi += pad;
  const x = (i) => 14 + (i / Math.max(1, curve.length)) * (W - 28);
  const y = (v) => 10 + (1 - (v - lo) / (hi - lo)) * (H - 20);
  const pts = [[x(0), y(0)], ...curve.map((c, i) => [x(i + 1), y(c.v)])];
  const line = pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join('');
  const area = `${line}L${pts[pts.length - 1][0].toFixed(1)},${y(0).toFixed(1)}L${pts[0][0].toFixed(1)},${y(0).toFixed(1)}Z`;
  const z = y(0);
  const dots = curve.length <= 60 ? curve.map((c, i) => `<circle cx="${x(i + 1).toFixed(1)}" cy="${y(c.v).toFixed(1)}" r="4.5" fill="${tone(c.pnl)}" stroke="#07090c" stroke-width="2"/>`).join('') : '';
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><clipPath id="above"><rect x="0" y="0" width="${W}" height="${z}"/></clipPath><clipPath id="below"><rect x="0" y="${z}" width="${W}" height="${H - z}"/></clipPath>
<linearGradient id="gu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${UP}" stop-opacity=".38"/><stop offset="1" stop-color="${UP}" stop-opacity="0"/></linearGradient>
<linearGradient id="gd" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${DOWN}" stop-opacity=".38"/><stop offset="1" stop-color="${DOWN}" stop-opacity="0"/></linearGradient></defs>
<line x1="0" x2="${W}" y1="${z}" y2="${z}" stroke="#3a414b" stroke-dasharray="6 6"/>
<path d="${area}" fill="url(#gu)" clip-path="url(#above)"/><path d="${area}" fill="url(#gd)" clip-path="url(#below)"/>
<path d="${line}" fill="none" stroke="${UP}" stroke-width="3.5" clip-path="url(#above)" stroke-linejoin="round"/>
<path d="${line}" fill="none" stroke="${DOWN}" stroke-width="3.5" clip-path="url(#below)" stroke-linejoin="round"/>${dots}</svg>`;
}

/** every trade's result as a bar, green up and red down (the latest 40) */
function barsSvg(rows, W, H) {
  const xs = rows.slice(-40);
  if (!xs.length) return '';
  const m = Math.max(...xs.map((r) => Math.abs(r.pnl)), 1e-9);
  const bw = (W - 8) / xs.length;
  const mid = H / 2;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="#2a3038"/>${xs
    .map((r, i) => {
      const h = Math.max(2, (Math.abs(r.pnl) / m) * (mid - 4));
      return `<rect x="${(4 + i * bw + bw * 0.14).toFixed(1)}" y="${(r.pnl >= 0 ? mid - h : mid).toFixed(1)}" width="${(bw * 0.72).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${tone(r.pnl)}"/>`;
    })
    .join('')}</svg>`;
}

/** the win-rate ring */
function ringSvg(rate, D = 176) {
  const r = D / 2 - 12;
  const c = 2 * Math.PI * r;
  const f = rate ?? 0;
  return `<svg width="${D}" height="${D}" viewBox="0 0 ${D} ${D}"><circle cx="${D / 2}" cy="${D / 2}" r="${r}" fill="none" stroke="${DOWN}" stroke-opacity="${rate === null ? 0.15 : 0.55}" stroke-width="14"/>
<circle cx="${D / 2}" cy="${D / 2}" r="${r}" fill="none" stroke="${UP}" stroke-width="14" stroke-linecap="round" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${D / 2} ${D / 2})"/></svg>`;
}

const tile = (label, value, color = '#eef1f4', sub = '') => `<div class="tile"><div class="tl">${label}</div><div class="tv" style="color:${color}">${value}</div>${sub ? `<div class="ts">${sub}</div>` : ''}</div>`;

/**
 * The card for one state of the buttons.
 * @param rows every journal row (any order)
 * @param state { period, mode, page }
 */
export function journalView(rows, state, now = Date.now()) {
  const s = { period: PERIODS[state.period] ? state.period : '30d', mode: MODES[state.mode] ? state.mode : 'live', page: Math.max(0, state.page | 0) };
  const shown = pick(rows, s, now);
  const st = journalStats(shown);
  const newest = [...shown].reverse();
  const pages = Math.max(1, Math.ceil(newest.length / PAGE));
  const page = Math.min(s.page, pages - 1);
  const list = newest.slice(page * PAGE, page * PAGE + PAGE);
  const maxSize = Math.max(...list.map(size).filter(ok), 1e-9);
  const W = 1080;
  const H = 1440;
  const head = `${MODES[s.mode]} · ${PERIODS[s.period].label}`;
  const empty = !shown.length;

  const trades = list
    .map((r) => {
      const z = isZar(r.quote);
      const sz = size(r);
      const long = r.side === 'buy';
      return `<div class="tr"><i style="background:${tone(r.pnl)}"></i>
<div class="c1"><div class="coin">${esc(r.coin ?? r.symbol ?? '?')} <span class="pill ${long ? 'l' : 's'}">${long ? 'LONG' : 'SHORT'}</span>${r.mode === 'paper' && s.mode === 'both' ? ' <span class="pill p">PAPER</span>' : ''}</div><div class="who">${esc(r.who ?? r.source)} · ${when(r.closed)}</div></div>
<div class="c2"><div class="szv">${sz === null ? '—' : money(sz, z, false)}</div><div class="szb"><b style="width:${sz === null ? 0 : Math.max(4, (sz / maxSize) * 100).toFixed(1)}%"></b></div><div class="px">${ok(r.entry) ? r.entry.toLocaleString('en-US', { maximumFractionDigits: r.entry >= 100 ? 2 : 4 }) : '—'} → ${ok(r.exit) ? r.exit.toLocaleString('en-US', { maximumFractionDigits: r.exit >= 100 ? 2 : 4 }) : '—'}</div></div>
<div class="c3" style="color:${tone(r.pnl)}"><div class="pv">${money(r.pnl, z)}</div><div class="rv">${rText(r.r)}</div></div></div>`;
    })
    .join('');

  const days = st.days.slice(-14);
  const dayMax = Math.max(...days.map((d) => Math.abs(d.v)), 1e-9);
  const dayBars = days.length >= 2 ? `<div class="sec">DAY BY DAY</div><div class="days">${days.map((d) => `<div class="day"><div class="dbar"><b style="height:${Math.max(2, (Math.abs(d.v) / dayMax) * 48).toFixed(0)}%;background:${tone(d.v)};${d.v >= 0 ? 'bottom:50%' : 'top:50%'}"></b></div><div class="dl">${d.d.slice(8)}</div></div>`).join('')}</div>` : '';

  const image = `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden}
/* the page's own background: the card's gradient stays on the card (drawn in strips, it must not restart at each one) */
html{background:#07090c}
body{background:radial-gradient(ellipse 80% 60% at 50% 0%,#141920 0%,#07090c 60%);color:#eef1f4;font-family:'Segoe UI',Inter,system-ui,sans-serif;padding:40px 52px}
.mono{font-family:'Cascadia Mono',Consolas,'JetBrains Mono',monospace}
.top{display:flex;justify-content:space-between;align-items:center}
.brand{font:600 19px 'Segoe UI',Inter,sans-serif;letter-spacing:.42em;color:#c9ced6}.brand b{display:block;font-size:30px;letter-spacing:.02em;color:#fff;margin-top:6px;font-weight:800}
.chip{font:700 17px 'Segoe UI',Inter,sans-serif;letter-spacing:.12em;text-transform:uppercase;border:1.5px solid #3a414b;border-radius:40px;padding:10px 20px;color:#dfe3e8;background:rgba(255,255,255,.04)}
.hero{display:flex;align-items:center;justify-content:space-between;margin:22px 0 16px}
.hl{font:700 18px 'Segoe UI',Inter,sans-serif;letter-spacing:.2em;color:#8b939e}
.hv{font:800 84px/1 'Segoe UI',Inter,sans-serif;letter-spacing:-.02em;margin-top:8px}
.hs{font-size:24px;color:#a3abb6;margin-top:10px}
.ring{position:relative;width:160px;height:160px}.ring div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
.ring b{font:800 46px 'Segoe UI',Inter,sans-serif}.ring span{font-size:17px;color:#a3abb6;margin-top:2px}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.tile{background:rgba(255,255,255,.035);border:1px solid #232931;border-radius:14px;padding:9px 16px}
.tl{font:700 14px 'Segoe UI',Inter,sans-serif;letter-spacing:.14em;color:#8b939e;text-transform:uppercase}.tv{font:800 29px 'Segoe UI',Inter,sans-serif;margin-top:4px}.ts{font-size:15px;color:#8b939e;margin-top:2px}
.sec{font:700 15px 'Segoe UI',Inter,sans-serif;letter-spacing:.22em;color:#8b939e;margin:18px 0 8px}
.panel{background:rgba(255,255,255,.025);border:1px solid #1e242b;border-radius:16px;padding:8px 0}
.days{display:flex;gap:6px;height:64px}.day{flex:1;display:flex;flex-direction:column}.dbar{position:relative;flex:1}.dbar b{position:absolute;left:12%;right:12%;border-radius:3px}.dl{text-align:center;font-size:14px;color:#6d7580;margin-top:4px}
.tr{display:flex;align-items:center;gap:18px;padding:9px 6px;border-bottom:1px solid #1b2027}.tr i{width:6px;align-self:stretch;border-radius:3px}
.c1{flex:1.35;min-width:0}.coin{font:800 26px 'Segoe UI',Inter,sans-serif}.who{font-size:17px;color:#8b939e;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pill{font:800 13px 'Segoe UI',Inter,sans-serif;letter-spacing:.1em;border-radius:6px;padding:3px 7px;vertical-align:4px}.pill.l{background:rgba(61,220,151,.16);color:${UP}}.pill.s{background:rgba(255,92,108,.16);color:${DOWN}}.pill.p{background:#262c34;color:#c9ced6}
.c2{flex:1}.szv{font:700 22px 'Segoe UI',Inter,sans-serif}.szb{height:8px;background:#1b2027;border-radius:5px;margin:6px 0 5px;overflow:hidden}.szb b{display:block;height:100%;background:linear-gradient(90deg,#9aa3ae,#e6e9ee);border-radius:5px}.px{font-size:15px;color:#8b939e}
.c3{width:200px;text-align:right}.pv{font:800 29px 'Segoe UI',Inter,sans-serif}.rv{font:700 18px 'Segoe UI',Inter,sans-serif;opacity:.85;margin-top:2px}
.foot{position:absolute;left:52px;right:52px;bottom:18px;display:flex;justify-content:space-between;font-size:16px;color:#6d7580}
.none{margin-top:180px;text-align:center;font-size:30px;color:#a3abb6;line-height:1.5}.none b{display:block;font-size:44px;color:#eef1f4;margin-bottom:12px}
</style></head><body>
<div class="top"><div class="brand">NOVUS ORDO<b>Trading journal</b></div><div class="chip">${esc(head)}</div></div>
${
  empty
    ? `<div class="none"><b>No finished trades here yet</b>Try another period, or Paper / Live + paper, with the buttons below.</div>`
    : `<div class="hero"><div><div class="hl">NET P&amp;L</div><div class="hv" style="color:${tone(st.net)}">${money(st.net)}</div><div class="hs">${st.trades} trade${st.trades === 1 ? '' : 's'}${st.totalR !== null ? ` · ${rText(st.totalR)}` : ''}${st.streak ? ` · ${Math.abs(st.streak)} ${st.streak > 0 ? 'win' : 'loss'}${Math.abs(st.streak) > 1 ? (st.streak > 0 ? 's' : 'es') : ''} in a row` : ''}</div></div>
<div class="ring">${ringSvg(st.winRate, 160)}<div><b>${st.winRate === null ? '—' : pct(st.winRate)}</b><span>${st.wins} W · ${st.losses} L</span></div></div></div>
<div class="tiles">
${tile('Profit factor', st.profitFactor === null ? '—' : st.profitFactor === Infinity ? '∞' : st.profitFactor.toFixed(2), st.profitFactor !== null && st.profitFactor >= 1 ? UP : st.profitFactor === null ? '#eef1f4' : DOWN)}
${tile('Avg win', st.avgWin === null ? '—' : money(st.avgWin), UP)}
${tile('Avg loss', st.avgLoss === null ? '—' : money(-st.avgLoss), DOWN)}
${tile('Avg size', st.avgSize === null ? '—' : money(st.avgSize, false, false), '#eef1f4', st.maxSize ? `largest ${money(st.maxSize, false, false)}` : '')}
${tile('Best trade', st.best ? money(st.best.pnl) : '—', UP, st.best ? esc(st.best.coin) : '')}
${tile('Worst trade', st.worst ? money(st.worst.pnl) : '—', DOWN, st.worst ? esc(st.worst.coin) : '')}
${tile('Max drawdown', st.maxDD > 0 ? money(-st.maxDD) : '$0.00', st.maxDD > 0 ? DOWN : '#eef1f4')}
${tile('Fees paid', money(st.fees, false, false), '#eef1f4')}
</div>
<div class="sec">EQUITY · CUMULATIVE P&amp;L</div><div class="panel">${equitySvg(st.curve, W - 104, 148)}</div>
${dayBars || `<div class="sec">EVERY TRADE</div><div class="panel">${barsSvg(shown.filter((r) => !isZar(r.quote)), W - 104, 86)}</div>`}
<div class="sec">TRADES · NEWEST FIRST${pages > 1 ? ` · PAGE ${page + 1} OF ${pages}` : ''}</div>
${trades}`
}
<div class="foot"><span>${when(now)}</span><span>${st.zar ? `Luno lane: ${money(st.zar.net, true)} over ${st.zar.trades} trade${st.zar.trades === 1 ? '' : 's'} · ` : ''}profits green · losses red</span></div>
</body></html>`;

  // the caption: the same story in words, for notifications and for reading without the picture
  const dot = (v) => (v > 0 ? '🟢' : v < 0 ? '🔴' : '⚪');
  const caption = empty
    ? `📒 <b>Trading journal</b> · ${esc(head)}\nNo finished trades in this period yet.`
    : [
        `📒 <b>Trading journal</b> · ${esc(head)}`,
        `${dot(st.net)} Net <b>${money(st.net)}</b>${st.totalR !== null ? ` (${rText(st.totalR)})` : ''} · ${st.trades} trades · win rate <b>${st.winRate === null ? '—' : pct(st.winRate)}</b>`,
        st.best || st.worst ? `Best ${st.best ? `${money(st.best.pnl)} ${esc(st.best.coin)}` : '—'} · Worst ${st.worst ? `${money(st.worst.pnl)} ${esc(st.worst.coin)}` : '—'}` : null,
        st.zar ? `Luno lane: ${dot(st.zar.net)} ${money(st.zar.net, true)} over ${st.zar.trades} trades` : null,
        `<i>Trades ${page * PAGE + 1}–${page * PAGE + list.length} of ${newest.length}, newest first</i>`,
      ]
        .filter(Boolean)
        .join('\n');

  const mark = (on, text) => (on ? `• ${text} •` : text);
  const keyboard = [
    Object.entries(PERIODS).map(([id, p]) => ({ text: mark(id === s.period, p.short), callback_data: jnData({ ...s, period: id, page: 0 }) })),
    [
      { text: mark(s.mode === 'live', '🔴 Live'), callback_data: jnData({ ...s, mode: 'live', page: 0 }) },
      { text: mark(s.mode === 'paper', '📝 Paper'), callback_data: jnData({ ...s, mode: 'paper', page: 0 }) },
      { text: mark(s.mode === 'both', 'Both'), callback_data: jnData({ ...s, mode: 'both', page: 0 }) },
    ],
    [
      ...(page > 0 ? [{ text: '◀ Newer', callback_data: jnData({ ...s, page: page - 1 }) }] : []),
      { text: `↻ ${page + 1}/${pages}`, callback_data: jnData({ ...s, page }) },
      ...(page < pages - 1 ? [{ text: 'Older ▶', callback_data: jnData({ ...s, page: page + 1 }) }] : []),
    ],
  ];
  return { image, caption, keyboard, stats: st, page, pages, width: W, height: H };
}
