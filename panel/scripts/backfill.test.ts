import { describe, expect, it } from 'vitest';
import { decide } from './backfill.ts';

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
