import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cache } from './cache';
import type { Op } from './queue';
import { seed } from './seed';

/** An in-memory stand-in for the browser's localStorage. */
export function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (k) => items.get(k) ?? null,
    key: (i) => [...items.keys()][i] ?? null,
    removeItem: (k) => void items.delete(k),
    setItem: (k, v) => void items.set(k, String(v)),
  };
}

const data = seed(new Date(2026, 10, 23));
const queue: Op[] = [{ kind: 'delete', table: 'sessions', id: 's1' }];
let local: Storage;

beforeEach(() => {
  local = memoryStorage();
  vi.stubGlobal('localStorage', local);
});
afterEach(() => vi.unstubAllGlobals());

describe('cache', () => {
  it('reads back what it saved, per account', () => {
    expect(cache.load('a')).toBeNull();
    cache.save('a', { data, queue, unremovedFiles: ['p9'], heldRemovals: [] });
    expect(cache.load('a')).toEqual(JSON.parse(JSON.stringify({ data, queue, unremovedFiles: ['p9'], heldRemovals: [] })));
    expect(cache.load('b')).toBeNull();
  });

  it('keeps unsent writes after the data is forgotten, and nothing once both are gone', () => {
    cache.save('a', { data: null, queue, unremovedFiles: [], heldRemovals: [] });
    expect(cache.load('a')).toEqual({ data: null, queue, unremovedFiles: [], heldRemovals: [] });
    cache.save('a', { data: null, queue: [], unremovedFiles: [], heldRemovals: [] });
    expect(local.length).toBe(0);
  });

  it('keeps the documents storage refused to remove after the data is forgotten, and reads a copy from before the list with none', () => {
    cache.save('a', { data: null, queue: [], unremovedFiles: ['p9'], heldRemovals: [] });
    expect(cache.load('a')).toEqual({ data: null, queue: [], unremovedFiles: ['p9'], heldRemovals: [] });
    cache.save('c', { data: null, queue: [], unremovedFiles: [], heldRemovals: ['p8'] });
    expect(cache.load('c')).toEqual({ data: null, queue: [], unremovedFiles: [], heldRemovals: ['p8'] });
    localStorage.setItem('eden.local.b', JSON.stringify({ data: null, queue }));
    expect(cache.load('b')).toEqual({ data: null, queue, unremovedFiles: [], heldRemovals: [] });
  });

  it.each([
    ['damaged JSON', '{"data":'],
    ['an older version', JSON.stringify({ data: { ...data, version: 0 }, queue: [] })],
    ['data missing a part', JSON.stringify({ data: { ...data, sessions: undefined }, queue: [] })],
    ['no queue', JSON.stringify({ data })],
  ])('ignores %s', (_, raw) => {
    local.setItem('eden.local.a', raw);
    expect(cache.load('a')).toBeNull();
  });

  it('survives storage that refuses reads and writes, or none at all', () => {
    const refuse = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { ...memoryStorage(), getItem: refuse, setItem: refuse });
    expect(cache.load('a')).toBeNull();
    expect(() => cache.save('a', { data, queue, unremovedFiles: [], heldRemovals: [] })).not.toThrow();
    vi.stubGlobal('localStorage', undefined);
    expect(cache.load('a')).toBeNull();
    expect(() => cache.save('a', { data, queue, unremovedFiles: [], heldRemovals: [] })).not.toThrow();
  });
});
