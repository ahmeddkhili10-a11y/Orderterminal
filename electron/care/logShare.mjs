// /log: the app's log sent to your phone, so a freeze or a dropped feed can be looked into from
// wherever you are. The newest part of novus.log goes as a file (the one before it too, when the
// newest is short), with a few lines on top saying what it shows: how often the app was held up and
// for how long, the window going unresponsive, exchanges not answering, rate limits.
//
// Anything shaped like a key or a token is blanked out before it leaves the computer — the log
// should never hold one, and this makes sure none is ever sent.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { card, head, note, table } from '../../src/shared/tgcard.ts';

/** the most of the log sent (its newest part), in bytes */
export const LOG_SEND_BYTES = 1_500_000;

/** key- and token-shaped strings blanked out */
export function redact(text) {
  return String(text)
    .replace(/\b\d{6,12}:[A-Za-z0-9_-]{30,}\b/g, '[telegram token removed]')
    .replace(/0x[0-9a-fA-F]{40,}/g, '[hex key or address removed]')
    .replace(/\b[0-9a-fA-F]{64,}\b/g, '[hex key removed]')
    .replace(/\b[1-9A-HJ-NP-Za-km-z]{80,}\b/g, '[key removed]')
    .replace(/(api[_-]?key|secret|password|passphrase|private[_-]?key)(["'\s:=]+)[^\s"',}]+/gi, '$1$2[removed]');
}

/** what the log says about the last `sinceMs` (lines carry ISO times) */
export function logSummary(text, now = Date.now(), sinceMs = 24 * 3_600_000) {
  const s = { busy: 0, worstBusy: 0, unresponsive: 0, noAnswer: 0, limited: 0, errors: 0, from: null };
  for (const line of String(text).split('\n')) {
    const t = Date.parse(line.slice(0, 24));
    if (!Number.isFinite(t) || now - t > sinceMs) continue;
    s.from ??= t;
    const busy = /the main process was busy for (\d+) ms/.exec(line);
    if (busy) {
      s.busy++;
      s.worstBusy = Math.max(s.worstBusy, Number(busy[1]));
    }
    if (/window unresponsive|stopped responding/i.test(line)) s.unresponsive++;
    if (/did not answer|timed? ?out|ETIMEDOUT|ECONNRESET/i.test(line)) s.noAnswer++;
    if (/\b429\b|rate.?limit|too many requests/i.test(line)) s.limited++;
    if (/ ERROR /.test(line)) s.errors++;
  }
  return s;
}

/**
 * The /log reply: a short summary, with the log attached as a file.
 * @param file the log's path (novus.log); the one before it (novus.old.log) sits beside it
 */
export function logReply(file, { now = Date.now(), read = (f) => readFileSync(f, 'utf8'), exists = existsSync } = {}) {
  if (!file || !exists(file)) return { html: card([head('📄', 'No log yet'), note('Novus Ordo has not written its log on this computer yet.')]) };
  let text = read(file);
  const old = join(dirname(file), 'novus.old.log');
  // a log just started afresh: the one before it goes in front
  if (text.length < LOG_SEND_BYTES / 2 && exists(old)) text = `${read(old)}\n----- (the log above is the one before; the newest follows) -----\n${text}`;
  if (text.length > LOG_SEND_BYTES) {
    const cut = text.indexOf('\n', text.length - LOG_SEND_BYTES);
    text = `----- (older lines left out) -----\n${text.slice(cut + 1)}`;
  }
  const s = logSummary(text, now);
  const stamp = new Date(now).toISOString().slice(0, 16).replace(/[-:T]/g, '');
  return {
    html: card([
      head('📄', 'Novus Ordo’s log', 'the last 24 hours, in short'),
      table([
        ['App held up', s.busy ? `${s.busy}× · longest ${(s.worstBusy / 1000).toFixed(1)} s` : 'never (over 0.3 s)'],
        ['Window not responding', s.unresponsive ? `${s.unresponsive}×` : 'never'],
        ['Exchange did not answer', s.noAnswer ? `${s.noAnswer}×` : 'never'],
        ['Rate limited (429)', s.limited ? `${s.limited}×` : 'never'],
        ['Errors', String(s.errors)],
      ]),
      note('The whole log is attached — forward it to whoever is helping you. Keys and tokens are blanked out.'),
    ]),
    document: { bytes: new TextEncoder().encode(redact(text)), name: `novus-log-${stamp}.txt` },
  };
}
