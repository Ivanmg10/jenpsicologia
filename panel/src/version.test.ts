import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkVersion, newVersionDeployed, onNewVersion, panelVersion, watchVersion, type VersionCheck } from './version';

// A copy of the panel open across a deploy keeps running its old code: it learns of the new build from version.json.

const answer = (status: number, body: string) => vi.fn(async () => new Response(body, { status }));

describe('checkVersion', () => {
  it('reads the deployed build from version.json, never from a cache, and compares it with its own', async () => {
    const same = answer(200, JSON.stringify({ version: panelVersion }));
    expect(await checkVersion(same, '/panel/version.json')).toBe('current');
    expect(same).toHaveBeenCalledWith('/panel/version.json', { cache: 'no-store' });
    expect(await checkVersion(answer(200, JSON.stringify({ version: 'otra' })), '/panel/version.json')).toBe('new');
  });

  it('is unknown when the file cannot be read: missing, the page instead of it, no version or no connection', async () => {
    expect(await checkVersion(answer(404, 'Not found'), '/panel/version.json')).toBe('unknown');
    expect(await checkVersion(answer(200, '<!doctype html><html></html>'), '/panel/version.json')).toBe('unknown');
    expect(await checkVersion(answer(200, '{}'), '/panel/version.json')).toBe('unknown');
    expect(await checkVersion(vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))), '/panel/version.json')).toBe('unknown');
  });
});

describe('watchVersion', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const page = () => Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });

  it('checks at once, when the panel gets focus or shows again, and every few minutes, until stopped', async () => {
    const win = new EventTarget();
    const doc = page();
    const check = vi.fn(async (): Promise<VersionCheck> => 'current');
    const stop = watchVersion({ window: win, document: doc }, check, 5 * 60_000);
    expect(check).toHaveBeenCalledTimes(1);
    win.dispatchEvent(new Event('focus'));
    expect(check).toHaveBeenCalledTimes(2);
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(check).toHaveBeenCalledTimes(2);
    doc.visibilityState = 'visible';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(check).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(check).toHaveBeenCalledTimes(4);
    stop();
    win.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(check).toHaveBeenCalledTimes(4);
  });

  it('tells the panel once a newer build is deployed, and keeps saying so', async () => {
    const heard = vi.fn();
    const unsubscribe = onNewVersion(heard);
    let deployed: VersionCheck = 'current';
    const stop = watchVersion({ window: new EventTarget(), document: page() }, async () => deployed, 60_000);
    await vi.advanceTimersByTimeAsync(0);
    expect(newVersionDeployed()).toBe(false);
    deployed = 'unknown';
    await vi.advanceTimersByTimeAsync(60_000);
    expect(newVersionDeployed()).toBe(false);
    deployed = 'new';
    await vi.advanceTimersByTimeAsync(60_000);
    expect(newVersionDeployed()).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
    deployed = 'current';
    await vi.advanceTimersByTimeAsync(60_000);
    expect(newVersionDeployed()).toBe(true);
    stop();
    unsubscribe();
  });
});

describe('version.json', () => {
  it('is served with no-store, so a check never reads a stored copy', () => {
    const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
    const rule = config.headers.find((h) => h.source === '/panel/version.json');
    expect(rule?.headers).toContainEqual({ key: 'Cache-Control', value: 'no-store' });
  });
});
