import { describe, expect, it } from 'vitest';
import { newReport } from './sessions';

describe('newReport', () => {
  it('makes the same informe whichever screen adds it: done, no time, its price and a trimmed note', () => {
    const r = newReport('s-1', { id: 'lucia', modality: 'online' }, '2026-11-30', 12_000, '  Para el colegio ');
    expect(r).toEqual({ id: 's-1', patientId: 'lucia', kind: 'report', date: '2026-11-30', time: '', modality: 'online', priceCents: 12_000, status: 'done', payment: null, source: 'panel', note: 'Para el colegio' });
    expect(newReport('s-2', { id: 'lucia', modality: 'online' }, '2026-11-30', 5000, '   ')).not.toHaveProperty('note');
  });
});
