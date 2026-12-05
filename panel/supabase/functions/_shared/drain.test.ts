import { describe, expect, it } from 'vitest';
import { backoffMs, BUDGET_MS, drainQueue } from './drain.ts';
import { GrantRevoked, HttpError, ProviderError } from './errors.ts';
import { memoryDb, OWNER } from './testing.ts';
import type { Job } from './types.ts';

const job = (id: number, over: Partial<Job> = {}): Job => ({ id, owner: OWNER, provider: 'google', entity: 'session', entity_id: `s${id}`, op: 'upsert', attempts: 0, ...over });
const clock = (start = Date.parse('2026-11-24T09:00:00Z')) => {
  let t = start;
  return { now: () => new Date(t), advance: (ms: number) => (t += ms) };
};

describe('drain loop', () => {
  it('backs off 1, 2, 4 … minutes and never more than an hour', () => {
    expect([0, 1, 2, 3, 5, 6, 7, 30].map((n) => backoffMs(n) / 60_000)).toEqual([1, 2, 4, 8, 32, 60, 60, 60]);
  });

  it('syncs in id order and closes each row', async () => {
    const m = memoryDb();
    m.queue.push(job(3), job(1), job(2));
    const seen: number[] = [];
    const summary = await drainQueue('google', m.db, async (j) => void seen.push(j.id), clock().now);
    expect(seen).toEqual([1, 2, 3]);
    expect(m.finished.map((f) => [f.id, f.outcome])).toEqual([[1, 'done'], [2, 'done'], [3, 'done']]);
    expect(summary).toEqual({ done: 3, retried: 0, held: 0 });
  });

  it('retries a failure after the backoff for its attempts, keeping only the provider code', async () => {
    const m = memoryDb();
    m.queue.push(job(1, { attempts: 3 }), job(2));
    const c = clock();
    await drainQueue('google', m.db, async (j) => {
      if (j.id === 1) throw new ProviderError('google', 503, 'backendError');
    }, c.now);
    expect(m.finished[0]).toEqual({ id: 1, outcome: 'retry', error: 'google 503 backendError', next: new Date(c.now().getTime() + 8 * 60_000) });
    expect(m.finished[1].outcome).toBe('done');
  });

  it('records its own failures by code and anything else by type only', async () => {
    const m = memoryDb();
    m.queue.push(job(1), job(2));
    await drainQueue('google', m.db, async (j) => {
      throw j.id === 1 ? new HttpError(409, 'settings') : new TypeError('Cannot read Lucía');
    }, clock().now);
    expect(m.finished.map((f) => f.error)).toEqual(['settings', 'TypeError']);
  });

  it('pauses on a rate limit for the Retry-After, holding the rest without counting attempts', async () => {
    const m = memoryDb();
    m.queue.push(job(1), job(2), job(3));
    const c = clock();
    await drainQueue('notion', m.db, async (j) => {
      if (j.id === 2) throw new ProviderError('notion', 429, 'rate_limited', 30);
    }, c.now);
    const at = new Date(c.now().getTime() + 30_000);
    expect(m.finished).toEqual([
      { id: 1, outcome: 'done', error: null, next: null },
      { id: 2, outcome: 'held', error: 'notion 429 rate_limited', next: at },
      { id: 3, outcome: 'held', error: null, next: at },
    ]);
  });

  it('treats Google 403 rateLimitExceeded as a rate limit too', async () => {
    const m = memoryDb();
    m.queue.push(job(1, { attempts: 2 }));
    await drainQueue('google', m.db, async () => {
      throw new ProviderError('google', 403, 'rateLimitExceeded');
    }, clock().now);
    expect(m.finished[0].outcome).toBe('held');
  });

  it('marks a refused grant broken and holds that owner only', async () => {
    const m = memoryDb();
    await m.db.saveToken({ owner: OWNER, provider: 'google', access_token: 'x' });
    m.queue.push(job(1), job(2), job(3, { owner: 'other' }));
    await drainQueue('google', m.db, async (j) => {
      if (j.owner === OWNER) throw new GrantRevoked('google');
    }, clock().now);
    expect(m.tokens.get(`${OWNER}/google`)?.broken_at).not.toBeNull();
    expect(m.finished.map((f) => [f.id, f.outcome])).toEqual([[1, 'held'], [2, 'held'], [3, 'done']]);
  });

  it('stops within its budget and wakes the next run for the rest', async () => {
    const m = memoryDb();
    for (let i = 1; i <= 25; i++) m.queue.push(job(i));
    const c = clock();
    await drainQueue('google', m.db, async () => void c.advance(BUDGET_MS / 12), c.now);
    expect(m.woke).toEqual(['google']);
    expect(m.finished.length).toBeLessThan(25);
    expect(m.finished.every((f) => f.outcome === 'done')).toBe(true);
  });
});
