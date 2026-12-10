import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../store/cache.test';
import { idleExpired } from './index';

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

describe('idleExpired', () => {
  const minute = 60_000;
  it('expires once she has been idle for her minutes, counting from the last activity any tab recorded', () => {
    const last = Date.parse('2026-11-24T10:00:00Z');
    localStorage.setItem('eden.actividad', String(last));
    expect(idleExpired(15, last + 14 * minute)).toBe(false);
    expect(idleExpired(15, last + 15 * minute)).toBe(true);
    expect(idleExpired(5, last + 6 * minute)).toBe(true);
  });

  it('never expires when she chose Nunca', () => {
    localStorage.setItem('eden.actividad', '1');
    expect(idleExpired(null)).toBe(false);
  });
});
