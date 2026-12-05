import { describe, expect, it, vi } from 'vitest';
import type { InboxEvent } from '../../supabase/functions/_shared/contract';
import { calendarCache, type Range } from './calendar';

// The windows Hoy and Sesiones read from calendar-inbox: one read per window at a time, kept per window, and her
// "No es sesión" / "Mostrar" applied to every window that holds the event.

const event = (id: string, date: string, over: Partial<InboxEvent> = {}): InboxEvent => ({ id, date, time: '10:00', minutes: 50, title: id, ...over });
const december: Range = { from: '2026-12-01', to: '2026-12-31' };
const week: Range = { from: '2026-11-30', to: '2026-12-06' };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe('calendar windows', () => {
  it('reads each window once at a time and keeps it by its dates', async () => {
    const read = vi.fn(async (range: Range) => (range.from === december.from ? [event('a', '2026-12-02')] : [event('a', '2026-12-02'), event('b', '2026-11-30')]));
    const cache = calendarCache(read);
    await Promise.all([cache.load(december), cache.load(december), cache.load(week)]);
    expect(read.mock.calls.map(([r]) => r)).toEqual([december, week]);
    expect(cache.get(december)?.map((e) => e.id)).toEqual(['a']);
    expect(cache.get(week)?.map((e) => e.id)).toEqual(['a', 'b']);
    expect(cache.get({ from: '2027-01-01', to: '2027-01-31' })).toBeUndefined();
    await cache.load(december);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('marks a hidden or shown event in every window that holds it, and tells its listeners', async () => {
    const cache = calendarCache(async (range) => (range === december ? [event('a', '2026-12-02')] : [event('a', '2026-12-02'), event('b', '2026-11-30')]));
    await cache.load(december);
    await cache.load(week);
    const heard = vi.fn();
    cache.subscribe(heard);
    cache.hide('a');
    expect(cache.get(december)).toEqual([event('a', '2026-12-02', { hidden: true })]);
    expect(cache.get(week)?.map((e) => [e.id, !!e.hidden])).toEqual([['a', true], ['b', false]]);
    cache.show('a');
    expect(cache.get(week)?.every((e) => !e.hidden)).toBe(true);
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('drops a read sent before her change, which answers with what the server knew then', async () => {
    const answer = deferred<InboxEvent[]>();
    const cache = calendarCache(vi.fn().mockResolvedValueOnce([event('a', '2026-12-02')]).mockReturnValueOnce(answer.promise));
    await cache.load(december);
    const refresh = cache.load(december);
    cache.hide('a');
    answer.resolve([event('a', '2026-12-02')]);
    await refresh;
    expect(cache.get(december)?.[0].hidden).toBe(true);
  });

  it('puts the windows back as they were when the server refuses the change', async () => {
    const cache = calendarCache(async () => [event('a', '2026-12-02')]);
    await cache.load(december);
    const before = cache.snapshot();
    cache.hide('a');
    cache.restore(before);
    expect(cache.get(december)?.[0].hidden).toBeUndefined();
  });

  it('keeps what it showed when a read fails, and forgets everything once cleared', async () => {
    const cache = calendarCache(vi.fn().mockResolvedValueOnce([event('a', '2026-12-02')]).mockRejectedValueOnce(new Error('network')));
    await cache.load(december);
    await expect(cache.load(december)).rejects.toThrow('network');
    expect(cache.get(december)?.map((e) => e.id)).toEqual(['a']);
    cache.clear();
    expect(cache.get(december)).toBeUndefined();
  });
});
