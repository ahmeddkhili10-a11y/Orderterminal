// /log: the log goes to your phone as a file, with what it shows on top — and never a key or token.
import { describe, expect, it } from 'vitest';
import { LOG_SEND_BYTES, logReply, logSummary, redact } from './logShare.mjs';
import { TelegramCommands } from '../../src/shared/telegram.ts';

const NOW = Date.UTC(2026, 11, 6, 10, 45);
const at = (min) => new Date(NOW - min * 60_000).toISOString();
const LOG = [
  `${at(30 * 60)} +1.00s WARN the main process was busy for 9000 ms`,
  `${at(10)} +2.00s WARN the main process was busy for 1800 ms · free memory 300 of 8000 MB`,
  `${at(9)} +3.00s WARN the main process was busy for 400 ms`,
  `${at(4)} +4.00s WARN window unresponsive · free memory 250 of 8000 MB`,
  `${at(4)} +4.10s WARN feed: Hyperliquid (its market list) did not answer in 30 s`,
  `${at(3)} +5.00s WARN hyperliquid 429 Too Many Requests`,
  `${at(2)} +6.00s ERROR something broke`,
].join('\n');

describe('/log', () => {
  it('sums up the last day: hold-ups and the longest, the window, exchanges not answering, rate limits, errors', () => {
    expect(logSummary(LOG, NOW)).toMatchObject({ busy: 2, worstBusy: 1800, unresponsive: 1, noAnswer: 1, limited: 1, errors: 1 });
  });

  it('blanks out anything shaped like a key or a token', () => {
    const key = `0x${'ab12'.repeat(16)}`;
    const addr = `0x${'cd34'.repeat(10)}`;
    const token = `123456789:${'A'.repeat(35)}`;
    const out = redact(`k ${key} a ${addr} t ${token} h ${'f'.repeat(64)} s ${'3'.repeat(88)} apiKey: "abc123" secret=xyz`);
    for (const bad of [key, addr, token, 'f'.repeat(64), '3'.repeat(88), 'abc123', 'xyz']) expect(out).not.toContain(bad);
    expect(out).toContain('[telegram token removed]');
  });

  it('attaches the newest part of the log, the one before it in front when the newest is short', () => {
    const files = { '/l/novus.log': LOG, '/l/novus.old.log': 'OLDER LINES' };
    const r = logReply('/l/novus.log', { now: NOW, read: (f) => files[f], exists: (f) => f in files });
    expect(r.document.name).toBe('novus-log-202612061045.txt');
    const text = new TextDecoder().decode(r.document.bytes);
    expect(text.indexOf('OLDER LINES')).toBeLessThan(text.indexOf('busy for 1800'));
    expect(r.html).toMatch(/2× · longest 1\.8 s/);
    // a long log: only its newest part, cut at a line
    const big = `${'x'.repeat(100)}\n`.repeat(30_000) + LOG;
    const r2 = logReply('/l/novus.log', { now: NOW, read: () => big, exists: (f) => f === '/l/novus.log' });
    const t2 = new TextDecoder().decode(r2.document.bytes);
    expect(t2.length).toBeLessThanOrEqual(LOG_SEND_BYTES + 100);
    expect(t2.startsWith('----- (older lines left out)')).toBe(true);
    expect(t2.endsWith('ERROR something broke')).toBe(true);
    expect(logReply('/none', { exists: () => false }).document).toBeUndefined();
  });

  it('is sent as a file to your chat only', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url: String(url), body: init?.body });
      return { json: async () => ({ ok: true, result: [] }) };
    };
    const files = { '/l/novus.log': LOG };
    const c = new TelegramCommands('123456:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghi', '42', () => ({ price: '', status: '' }), fetchImpl, () => undefined, {
      command: async (cmd) => (cmd === '/log' ? [logReply('/l/novus.log', { now: NOW, read: (f) => files[f], exists: (f) => f in files })] : null),
    });
    await c.handle([{ update_id: 1, message: { text: '/log', chat: { id: 999 } } }]);
    expect(calls).toHaveLength(0);
    await c.handle([{ update_id: 2, message: { text: '/log', chat: { id: 42 } } }]);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toMatch(/\/sendDocument$/);
    const doc = calls[0].body.get('document');
    expect(doc.name).toBe('novus-log-202612061045.txt');
    expect(await doc.text()).toContain('busy for 1800 ms');
  });
});
