// The loop both drains run: claim due rows, sync each, record the outcome. The queue itself (order per record,
// coalescing, leases) lives in SQL (supabase/migrations/20261125000000_connectors.sql).

import type { Provider } from './contract.ts';
import { DbError, GrantRevoked, HttpError, MissingSecret, ProviderError } from './errors.ts';
import type { Db, Job } from './types.ts';

/** Wait after the n-th failure in a row: 1, 2, 4 … minutes, at most an hour, so the queue resumes within the hour
 *  after an outage ends and an outage of days costs one request an hour per record. */
export const backoffMs = (attempts: number): number => Math.min(60, 2 ** attempts) * 60_000;

/** Rows taken per claim: small, so a stopped run leaves little claimed. */
export const BATCH = 10;
/** Stop claiming after this long, inside the 150 s an Edge Function may run on the Free plan
 *  (https://supabase.com/docs/guides/functions/limits); the next run, woken at once, continues. */
export const BUDGET_MS = 100_000;

/** Provider answers that mean "slow down": wait what it asked, then carry on, without counting a failure. */
export function isRateLimit(error: unknown): error is ProviderError {
  if (!(error instanceof ProviderError)) return false;
  if (error.status === 429 || error.status === 529) return true;
  // https://developers.google.com/workspace/calendar/api/guides/errors (403 rateLimitExceeded, userRateLimitExceeded)
  return error.status === 403 && /rateLimitExceeded/.test(error.code);
}

/** What sync_queue.last_error keeps: our errors' codes, or the type of any other (never a message that could quote data). */
const errorCode = (error: unknown): string =>
  error instanceof ProviderError || error instanceof GrantRevoked || error instanceof HttpError || error instanceof DbError || error instanceof MissingSecret
    ? error.message
    : error instanceof Error
      ? error.name
      : 'error';

export interface Summary {
  done: number;
  retried: number;
  held: number;
}

/** Runs until the queue has nothing due, the budget is spent or the provider asks to slow down. */
export async function drainQueue(provider: Provider, db: Db, sync: (job: Job) => Promise<void>, now: () => Date): Promise<Summary> {
  const started = now().getTime();
  const summary: Summary = { done: 0, retried: 0, held: 0 };
  const revoked = new Set<string>();
  for (;;) {
    if (now().getTime() - started > BUDGET_MS) {
      await db.wake(provider);
      return summary;
    }
    const jobs = (await db.claim(provider, BATCH)).sort((a, b) => a.id - b.id);
    if (jobs.length === 0) return summary;
    let pause: Date | null = null;
    for (const job of jobs) {
      if (pause || revoked.has(job.owner)) {
        await db.finish(job.id, 'held', null, pause);
        summary.held++;
        continue;
      }
      try {
        await sync(job);
        await db.finish(job.id, 'done', null, null);
        summary.done++;
      } catch (error) {
        if (error instanceof GrantRevoked) {
          revoked.add(job.owner);
          await db.markBroken(job.owner, provider);
          await db.finish(job.id, 'held', errorCode(error), null);
          summary.held++;
        } else if (isRateLimit(error)) {
          pause = new Date(now().getTime() + (error.retryAfter ? error.retryAfter * 1000 : backoffMs(job.attempts)));
          await db.finish(job.id, 'held', errorCode(error), pause);
          summary.held++;
        } else {
          await db.finish(job.id, 'retry', errorCode(error), new Date(now().getTime() + backoffMs(job.attempts)));
          summary.retried++;
        }
      }
    }
    if (pause) return summary;
  }
}
