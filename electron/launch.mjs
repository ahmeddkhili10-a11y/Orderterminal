// Opening Novus Ordo, every time, visibly. Only one copy may run (it owns the database and the
// trading), so a second click hands over to the copy that is open. What went wrong before:
//   • a click showed nothing at all while it waited for the open copy to answer;
//   • the open copy said "my window is showing" whenever Windows said it was visible — even when
//     the window was not being drawn (the graphics card stuck, or started with Windows before the
//     screen was ready), so every click handed over to an invisible window and left;
//   • a frozen copy needed a dialog answered, and a copy restarted by itself left no process
//     number to close it with.
// Now the open copy writes a heartbeat (alive.json) every two seconds and answers a second click
// in steps (status.json): received → repairing → shown (show-ack.json, handover.mjs) — "shown"
// only after a snapshot of its window proves it is being drawn. The new copy shows a small
// window of its own while it waits, and decides with `decide()` below.
import { execFileSync } from 'node:child_process';
import { readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const ALIVE = 'alive.json';
const STATUS = 'status.json';
const WAITER = 'waiter.json';

/** the open copy is frozen when its heartbeat is this old */
export const STALE_MS = 20_000;
/** a copy still starting up (no window yet) is given this long before it counts as stuck */
export const START_GRACE_MS = 120_000;
/** an old copy (no heartbeat at all) is given this long to answer, as before */
export const LEGACY_MS = 8_000;
/** a responsive copy that has not even said it heard the click */
export const UNHEARD_MS = 12_000;
/** never wait longer than this before asking you (longer than the start-up grace, so a copy stuck
 *  while starting is closed by itself rather than asked about) */
export const MAX_WAIT_MS = START_GRACE_MS + 30_000;

const readJson = (dir, f) => {
  try {
    return JSON.parse(readFileSync(join(dir, f), 'utf8'));
  } catch {
    return null;
  }
};
const writeJson = (dir, f, v) => {
  try {
    writeFileSync(join(dir, f), JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};

/** the open copy's heartbeat: who it is, when it started, where it is, whether its window is up */
export function writeAlive(dir, a, now = Date.now()) {
  return writeJson(dir, ALIVE, { pid: a.pid ?? process.pid, started: a.started, t: now, step: a.step ?? 'starting', shown: !!a.shown, safe: !!a.safe, v: 2 });
}
export const readAlive = (dir) => readJson(dir, ALIVE);
/** closed properly: no heartbeat left behind to be mistaken for a running copy */
export function clearAlive(dir, pid = process.pid) {
  try {
    if (readJson(dir, ALIVE)?.pid === pid) rmSync(join(dir, ALIVE), { force: true });
  } catch {
    /* nothing to do */
  }
}

/**
 * Is process `pid` really Novus Ordo (this same program)? Windows reuses process numbers, so a
 * heartbeat left behind could name some other program — that one is never closed.
 */
export function sameApp(pid, exe = process.execPath, platform = process.platform) {
  try {
    if (platform === 'win32') {
      const out = execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
      return out.toLowerCase().includes(`"${basename(exe).toLowerCase()}"`);
    }
    if (platform === 'linux') return basename(readlinkSync(`/proc/${pid}/exe`)) === basename(exe);
    const out = execFileSync('ps', ['-p', String(pid), '-o', 'comm='], { encoding: 'utf8', timeout: 5000 });
    return basename(out.trim()) === basename(exe);
  } catch {
    return false;
  }
}

/** the open copy's answer to a click, step by step (`state`: received, repairing, restarting) */
export function writeStatus(dir, state, text, now = Date.now()) {
  return writeJson(dir, STATUS, { t: now, state, text: String(text ?? '').slice(0, 160), pid: process.pid });
}
export const readStatus = (dir) => readJson(dir, STATUS);

/** one waiting click at a time: the others leave at once (the open copy has heard them already) */
export function claimWaiter(dir, isAlive, now = Date.now(), pid = process.pid) {
  const w = readJson(dir, WAITER);
  if (w && w.pid !== pid && now - Number(w.t) < 4000 && isAlive(w.pid)) return false;
  writeJson(dir, WAITER, { pid, t: now });
  return true;
}
export function beatWaiter(dir, now = Date.now(), pid = process.pid) {
  writeJson(dir, WAITER, { pid, t: now });
}

/**
 * What the new copy does next. In: the time, when it asked, the open copy's answer (ack), its
 * heartbeat (alive), its step-by-step status, and whether its process is there.
 * Out: { act: 'done' | 'wait' | 'relaunch' | 'kill' | 'ask', text }
 *   done      the open copy's window is on screen and drawing — leave
 *   wait      keep waiting, saying `text`
 *   relaunch  the open copy has gone — start this one properly
 *   kill      the open copy is frozen — close it, then start this one
 *   ask       an older copy (no heartbeat), or a very long wait — ask you (the old dialog)
 */
export function decide({ now, askedAt, ack, alive, status, pidAlive }) {
  const waited = now - askedAt;
  if (ack && Number(ack.t) >= askedAt) return { act: 'done', text: 'Novus Ordo is open' };
  // an older copy without a heartbeat: the old rule (eight seconds for an answer)
  if (!alive || !alive.pid) return waited < LEGACY_MS ? { act: 'wait', text: 'asking the open copy to show its window' } : { act: 'ask', text: '' };
  // it said it is restarting itself (without the graphics card): its process goes away on purpose — wait
  // for the new one (for up to a minute)
  const restarting = status && Number(status.t) >= askedAt && status.state === 'restarting' && now - Number(status.t) < 60_000;
  if (restarting && !(pidAlive(alive.pid) && alive.shown && Number(alive.started) >= askedAt)) return { act: 'wait', text: status.text || 'restarting' };
  if (!pidAlive(alive.pid)) return { act: 'relaunch', text: 'the open copy has closed — starting Novus Ordo' };
  // the open copy restarted itself (without the graphics card) and the new one's window is up
  if (alive.shown && Number(alive.started) >= askedAt) return { act: 'done', text: 'Novus Ordo is open' };
  if (waited > MAX_WAIT_MS) return { act: 'ask', text: '' };
  const beatAge = now - Number(alive.t);
  const heard = status && Number(status.t) >= askedAt;
  // it heard the click and is fixing its window, or restarting itself: wait for it
  if (heard && (status.state === 'repairing' || status.state === 'restarting')) return { act: 'wait', text: status.text || 'repairing the window' };
  if (beatAge >= STALE_MS) {
    // frozen — unless it is still starting up (opening a large database can take a while)
    if (!alive.shown && now - Number(alive.started) < START_GRACE_MS) return { act: 'wait', text: `still starting (${alive.step})` };
    return { act: 'kill', text: 'the open copy is frozen — closing it and starting again' };
  }
  if (!alive.shown) return { act: 'wait', text: `still starting (${alive.step})` };
  // its heartbeat goes on, but it never even said it heard the click (a copy from this version says
  // so within moments): from where you sit it is as stuck as a frozen one — closed, and started again
  if (!heard && waited > UNHEARD_MS) return { act: 'kill', text: 'the open copy is not answering — closing it and starting again' };
  return { act: 'wait', text: heard ? status.text || 'bringing the window to the front' : 'asking the open copy to show its window' };
}

/**
 * A snapshot of the window, judged: is it being drawn? `capture` is webContents.capturePage.
 * 'ok' when the picture has some detail in it; 'blank' when it is one flat colour (or empty);
 * 'timeout' when no picture comes back at all (the graphics process is stuck).
 */
export async function judgeDrawing(capture, { timeoutMs = 4000 } = {}) {
  let timer;
  const img = await Promise.race([
    Promise.resolve()
      .then(capture)
      .catch(() => null),
    new Promise((r) => (timer = setTimeout(() => r('timeout'), timeoutMs))),
  ]);
  clearTimeout(timer);
  if (img === 'timeout') return 'timeout';
  if (!img || img.isEmpty()) return 'blank';
  const small = img.resize({ width: 48, height: 30 }).toBitmap();
  const seen = new Set();
  for (let i = 0; i < small.length; i += 4) seen.add((small[i] << 16) | (small[i + 1] << 8) | small[i + 2]);
  return seen.size > 2 ? 'ok' : 'blank';
}

/** the small window a second click shows while it waits (its own page: nothing to load) */
export function waitHtml(text) {
  const esc = (x) => String(x).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  return `<!doctype html><html><head><meta charset="utf-8"><title>Novus Ordo</title><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>
html,body{margin:0;height:100%;background:#050505;color:#e8e8e8;font:13px/1.45 Segoe UI,system-ui,sans-serif;-webkit-user-select:none;overflow:hidden}
.b{padding:22px 26px;border:1px solid #2a2a2a;height:100%;box-sizing:border-box}
h1{margin:0 0 6px;font-size:15px;letter-spacing:.32em;font-weight:600}
.s{color:#f0b90b}.m{color:#8a8a8a;font-size:11.5px;margin-top:10px}
.bar{height:2px;background:#1c1c1c;margin:12px 0 0;overflow:hidden}.bar i{display:block;height:100%;width:30%;background:#c9c9c9;animation:a 1.4s linear infinite}
@keyframes a{from{transform:translateX(-100%)}to{transform:translateX(340%)}}
</style></head><body><div class="b"><h1>NOVUS ORDO</h1><div>Already open — <span class="s">${esc(text)}</span>…</div><div class="bar"><i></i></div>
<div class="m">Your keys, strategies and trades are safe. This closes by itself.</div></div></body></html>`;
}
