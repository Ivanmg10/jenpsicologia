import { describe, expect, it } from 'vitest';
import { ProviderError } from '../supabase/functions/_shared/errors.ts';
import { decide, retryOnceAfter429 } from './backfill.ts';

describe('backfill of the Primera sesión day', () => {
  it("takes Notion's day within the month the import kept, or an earlier one", () => {
    expect(decide('2025-03', '2025-03-04')).toEqual({ since: '2025-03-04' });
    expect(decide('2025-03', '2025-03-31')).toEqual({ since: '2025-03-31' });
    expect(decide('2025-03', '2024-11-20')).toEqual({ since: '2024-11-20' });
  });

  it('never moves a patient to a later month', () => {
    expect(decide('2025-03', '2025-04-01')).toEqual({ skip: 'later' });
    expect(decide('2025-12', '2026-01-02')).toEqual({ skip: 'later' });
  });

  it('fills a patient the import left without a start', () => {
    expect(decide(null, '2025-03-04')).toEqual({ since: '2025-03-04' });
  });

  it('keeps a day already stored: she set it, or a later import brought it', () => {
    expect(decide('2025-03-10', '2025-03-04')).toEqual({ skip: 'hasDay' });
    expect(decide('2025-03-04', '2025-03-04')).toEqual({ skip: 'hasDay' });
  });

  it('changes nothing without a real day in Notion', () => {
    expect(decide('2025-03', null)).toEqual({ skip: 'noNotionDay' });
    expect(decide('2025-03', '2025-02-30')).toEqual({ skip: 'noNotionDay' });
    expect(decide(null, '2025-03')).toEqual({ skip: 'noNotionDay' });
  });
});

describe("backfill under Notion's rate limit", () => {
  const limited = (retryAfter?: number) => new ProviderError('notion', 429, 'rate_limited', retryAfter);
  const run = async (answers: (Error | string)[]) => {
    const waits: number[] = [];
    let calls = 0;
    const call = async () => {
      const answer = answers[calls++];
      if (answer instanceof Error) throw answer;
      return answer;
    };
    const result = await retryOnceAfter429(call, async (ms) => void waits.push(ms)).catch((error: unknown) => error);
    return { result, waits, calls };
  };

  it('waits the Retry-After Notion asks for and tries once more', async () => {
    expect(await run([limited(2), 'ok'])).toEqual({ result: 'ok', waits: [2000], calls: 2 });
    expect(await run(['ok'])).toEqual({ result: 'ok', waits: [], calls: 1 });
  });

  it('waits at most 30 seconds, and a second when Notion gives no Retry-After', async () => {
    expect((await run([limited(120), 'ok'])).waits).toEqual([30_000]);
    expect((await run([limited(), 'ok'])).waits).toEqual([1000]);
  });

  it('gives up after the second 429, and passes any other error straight on', async () => {
    const twice = await run([limited(1), limited(1), 'ok']);
    expect(twice.calls).toBe(2);
    expect(twice.result).toMatchObject({ status: 429 });
    const gone = new ProviderError('notion', 404, 'object_not_found');
    expect(await run([gone, 'ok'])).toEqual({ result: gone, waits: [], calls: 1 });
  });
});
