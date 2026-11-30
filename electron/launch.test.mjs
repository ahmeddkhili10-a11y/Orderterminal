import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { claimWaiter, decide, sameApp, judgeDrawing, LEGACY_MS, MAX_WAIT_MS, readAlive, readStatus, STALE_MS, START_GRACE_MS, UNHEARD_MS, writeAlive, writeStatus } from './launch.mjs';

const T = 1_000_000_000;
const yes = () => true;
const no = () => false;
const up = (o = {}) => ({ pid: 42, started: T - 600_000, t: T, step: 'running', shown: true, ...o });

describe('a second click on Novus Ordo', () => {
  it('leaves once the open copy says its window is on screen and drawing', () => {
    expect(decide({ now: T + 2000, askedAt: T, ack: { t: T + 1500 }, alive: up(), status: null, pidAlive: yes }).act).toBe('done');
    // an answer from an earlier click does not count
    expect(decide({ now: T + 2000, askedAt: T, ack: { t: T - 1 }, alive: up(), status: null, pidAlive: yes }).act).toBe('wait');
  });

  it('waits while the open copy is repairing its window or restarting itself', () => {
    const r = decide({ now: T + 30_000, askedAt: T, ack: null, alive: up({ t: T - 25_000 }), status: { t: T + 100, state: 'repairing', text: 'redrawing the window' }, pidAlive: yes });
    expect(r).toEqual({ act: 'wait', text: 'redrawing the window' });
    expect(decide({ now: T + 20_000, askedAt: T, ack: null, alive: up(), status: { t: T + 50, state: 'restarting', text: 'restarting without the graphics card' }, pidAlive: yes }).act).toBe('wait');
  });

  it('closes a frozen copy by itself (heartbeat silent for 20 s), without asking', () => {
    const r = decide({ now: T + 5000, askedAt: T, ack: null, alive: up({ t: T + 5000 - STALE_MS }), status: null, pidAlive: yes });
    expect(r.act).toBe('kill');
  });

  it('gives a copy that is still starting up time (a large database can take a while), then closes it', () => {
    const starting = up({ shown: false, step: 'database', started: T - 30_000, t: T - 25_000 });
    expect(decide({ now: T + 1000, askedAt: T, ack: null, alive: starting, status: null, pidAlive: yes })).toEqual({ act: 'wait', text: 'still starting (database)' });
    const tooLong = { ...starting, started: T - START_GRACE_MS - 1 };
    expect(decide({ now: T + 1000, askedAt: T, ack: null, alive: tooLong, status: null, pidAlive: yes }).act).toBe('kill');
  });

  it('leaves when the open copy restarted itself and the new copy has its window up', () => {
    const fresh = up({ pid: 43, started: T + 9000, t: T + 12_000, shown: true });
    expect(decide({ now: T + 12_500, askedAt: T, ack: null, alive: fresh, status: { t: T + 100, state: 'restarting' }, pidAlive: yes }).act).toBe('done');
  });

  it('a copy restarting itself on purpose is waited for, not replaced', () => {
    const st = { t: T + 100, state: 'restarting', text: 'restarting without the graphics card' };
    // the old process has gone and the new one has not written its heartbeat yet
    expect(decide({ now: T + 6000, askedAt: T, ack: null, alive: up(), status: st, pidAlive: no })).toEqual({ act: 'wait', text: 'restarting without the graphics card' });
    // the new one is up
    expect(decide({ now: T + 15_000, askedAt: T, ack: null, alive: up({ pid: 50, started: T + 7000, t: T + 14_000 }), status: st, pidAlive: yes }).act).toBe('done');
    // a restart that never came back: after a minute, start this copy
    expect(decide({ now: T + 70_000, askedAt: T, ack: null, alive: up(), status: st, pidAlive: no }).act).toBe('relaunch');
  });

  it('never mistakes another program for Novus Ordo', () => {
    expect(sameApp(process.pid, process.execPath)).toBe(true);
    expect(sameApp(process.pid, '/usr/bin/not-novus')).toBe(false);
    expect(sameApp(999_999_999)).toBe(false);
  });

  it('starts properly when the open copy has gone', () => {
    expect(decide({ now: T + 1000, askedAt: T, ack: null, alive: up(), status: null, pidAlive: no }).act).toBe('relaunch');
  });

  it('an older copy without a heartbeat: the old rule (eight seconds, then ask)', () => {
    expect(decide({ now: T + LEGACY_MS - 1, askedAt: T, ack: null, alive: null, status: null, pidAlive: yes }).act).toBe('wait');
    expect(decide({ now: T + LEGACY_MS + 1, askedAt: T, ack: null, alive: null, status: null, pidAlive: yes }).act).toBe('ask');
  });

  it('a copy that is running but never hears the click is closed and started again', () => {
    expect(decide({ now: T + UNHEARD_MS + 1, askedAt: T, ack: null, alive: up({ t: T + UNHEARD_MS }), status: null, pidAlive: yes }).act).toBe('kill');
    expect(decide({ now: T + UNHEARD_MS - 1, askedAt: T, ack: null, alive: up({ t: T + UNHEARD_MS }), status: null, pidAlive: yes }).act).toBe('wait');
  });

  it('asks only after a very long wait', () => {
    expect(decide({ now: T + MAX_WAIT_MS + 1, askedAt: T, ack: null, alive: up({ t: T + MAX_WAIT_MS }), status: { t: T + 1, state: 'repairing' }, pidAlive: yes }).act).toBe('ask');
  });

  it('one waiting window for many quick clicks', () => {
    const dir = mkdtempSync(join(tmpdir(), 'novus-launch-'));
    expect(claimWaiter(dir, yes, T, 100)).toBe(true);
    expect(claimWaiter(dir, yes, T + 500, 101)).toBe(false);
    // the first one has gone: the next takes over
    expect(claimWaiter(dir, no, T + 600, 102)).toBe(true);
    // or its claim has gone stale
    expect(claimWaiter(dir, yes, T + 600 + 5000, 103)).toBe(true);
  });

  it('heartbeat and status files round-trip', () => {
    const dir = mkdtempSync(join(tmpdir(), 'novus-launch-'));
    writeAlive(dir, { pid: 7, started: T - 5, step: 'page', shown: false }, T);
    expect(readAlive(dir)).toMatchObject({ pid: 7, started: T - 5, t: T, step: 'page', shown: false });
    writeStatus(dir, 'repairing', 'redrawing the window', T + 1);
    expect(readStatus(dir)).toMatchObject({ t: T + 1, state: 'repairing', text: 'redrawing the window' });
  });
});

describe('is the window really being drawn?', () => {
  const img = (pixels) => ({
    isEmpty: () => pixels.length === 0,
    resize: () => ({ toBitmap: () => Buffer.from(pixels.flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255, 255])) }),
  });
  it('a picture with detail: yes; one flat colour or empty: blank; no picture at all: stuck', async () => {
    expect(await judgeDrawing(async () => img([0x000000, 0xffffff, 0x808080, 0x123456]))).toBe('ok');
    expect(await judgeDrawing(async () => img([0, 0, 0, 0]))).toBe('blank');
    expect(await judgeDrawing(async () => img([]))).toBe('blank');
    expect(await judgeDrawing(() => new Promise(() => {}), { timeoutMs: 50 })).toBe('timeout');
    expect(await judgeDrawing(async () => Promise.reject(new Error('gone')))).toBe('blank');
  });
});
