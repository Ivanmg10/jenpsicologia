import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Patient, Session } from '../domain/types';
import type { AppData } from './index';
import { applyOps, batchSize, enqueue, opKey, type Op } from './queue';
import { defaultSettings } from './defaults';
import { initialVerifactuState } from '../domain/verifactu';

const empty: AppData = { version: 1, patients: [], sessions: [], tasks: [], invoices: [], settings: defaultSettings(), verifactu: initialVerifactuState, ui: { discreet: false } };
const patient = (id: string, name: string): Patient => ({ id, number: 1, name, status: 'active', dni: null, modality: 'online', priceCents: 6000, defaultPayment: null, since: null });
const session = (id: string, patientId: string, note: string): Session => ({
  id,
  patientId,
  date: '2026-11-23',
  time: '16:00',
  modality: 'online',
  priceCents: 6000,
  status: 'upcoming',
  payment: null,
  source: 'panel',
  note,
});

// A few ids, so random sequences keep touching the same rows.
const patientIds = fc.constantFrom('p1', 'p2', 'p3');
const sessionIds = fc.constantFrom('s1', 's2', 's3', 's4');
const op: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ id: patientIds, name: fc.string({ maxLength: 4 }) }).map(({ id, name }): Op => ({ kind: 'upsert', table: 'patients', row: patient(id, name) })),
  fc.record({ id: sessionIds, patientId: patientIds, note: fc.string({ maxLength: 4 }) }).map(({ id, patientId, note }): Op => ({ kind: 'upsert', table: 'sessions', row: session(id, patientId, note) })),
  patientIds.map((id): Op => ({ kind: 'delete', table: 'patients', id })),
  sessionIds.map((id): Op => ({ kind: 'delete', table: 'sessions', id })),
  fc.string({ maxLength: 4 }).map((legalText): Op => ({ kind: 'settings', patch: { legalText } })),
  fc.boolean().map((onboarded): Op => ({ kind: 'settings', patch: { onboarded } })),
);

const byId = <T extends { id: string }>(list: T[]) => [...list].sort((a, b) => a.id.localeCompare(b.id));
const normal = (data: AppData) => ({ ...data, patients: byId(data.patients), sessions: byId(data.sessions) });

describe('queue', () => {
  it('lands the same data whether every op is sent or only the coalesced queue', () => {
    fc.assert(
      fc.property(fc.array(op, { maxLength: 30 }), fc.nat(5), (ops, sending) => {
        let queue: Op[] = [];
        for (const next of ops) queue = enqueue(queue, next, Math.min(sending, queue.length));
        // Rows are a set on the server (the panel sorts what it shows), so compare them by id.
        expect(normal(applyOps(empty, queue))).toEqual(normal(applyOps(empty, ops)));
      }),
      { numRuns: 500 },
    );
  });

  it('sends each row at most once among the ops not yet in flight, besides a patient deleted and re-created', () => {
    fc.assert(
      fc.property(fc.array(op, { maxLength: 30 }), (ops) => {
        const queue = ops.reduce((q: Op[], next) => enqueue(q, next, 0), []);
        const keys = queue.filter((o) => !(o.kind === 'delete' && o.table === 'patients')).map(opKey);
        expect(new Set(keys).size).toBe(keys.length);
        const deletes = queue.filter((o) => o.kind === 'delete' && o.table === 'patients').map(opKey);
        expect(new Set(deletes).size).toBe(deletes.length);
      }),
    );
  });

  it('keeps a patient delete ahead of their re-creation, so the sessions they had still go', () => {
    const ops: Op[] = [
      { kind: 'upsert', table: 'sessions', row: session('s1', 'p2', '') },
      { kind: 'delete', table: 'patients', id: 'p2' },
      { kind: 'upsert', table: 'patients', row: patient('p2', '') },
    ];
    const queue = ops.reduce((q: Op[], next) => enqueue(q, next, 0), []);
    expect(queue.map(opKey)).toEqual(['sessions:s1', 'patients:p2', 'patients:p2']);
    expect(applyOps(empty, queue).sessions).toEqual([]);
  });

  it('leaves the ops being sent where they are', () => {
    const first: Op = { kind: 'upsert', table: 'patients', row: patient('p1', 'Ana') };
    const again: Op = { kind: 'upsert', table: 'patients', row: patient('p1', 'Ana B.') };
    expect(enqueue([first], again, 1)).toEqual([first, again]);
    expect(enqueue([first], again, 0)).toEqual([again]);
  });

  it('deleting a patient takes their sessions, as the server does', () => {
    const data = applyOps(empty, [
      { kind: 'upsert', table: 'patients', row: patient('p1', 'Ana') },
      { kind: 'upsert', table: 'sessions', row: session('s1', 'p1', '') },
      { kind: 'upsert', table: 'sessions', row: session('s2', 'p2', '') },
      { kind: 'delete', table: 'patients', id: 'p1' },
    ]);
    expect(data.patients).toEqual([]);
    expect(data.sessions.map((s) => s.id)).toEqual(['s2']);
  });

  it('batches consecutive writes of one table and kind', () => {
    const up = (id: string): Op => ({ kind: 'upsert', table: 'sessions', row: session(id, 'p1', '') });
    expect(batchSize([])).toBe(0);
    expect(batchSize([up('a'), up('b'), { kind: 'delete', table: 'sessions', id: 'c' }, up('d')])).toBe(2);
    expect(batchSize([{ kind: 'settings', patch: {} }, { kind: 'settings', patch: {} }])).toBe(1);
    expect(batchSize(Array.from({ length: 700 }, (_, i) => up(String(i))))).toBe(500);
    expect(batchSize(Array.from({ length: 300 }, (_, i): Op => ({ kind: 'delete', table: 'patients', id: String(i) })))).toBe(100);
  });

  it('keeps a deleted patient\'s documents op apart from their rows, changing no data', () => {
    const files: Op = { kind: 'files', patientId: 'p1' };
    expect(opKey(files)).toBe('files:p1');
    expect(applyOps(empty, [files])).toBe(empty);
    const queue = enqueue(enqueue([], { kind: 'delete', table: 'patients', id: 'p1' }, 0), files, 0);
    expect(queue.map(opKey)).toEqual(['patients:p1', 'files:p1']);
    expect(batchSize([files, files])).toBe(1);
  });
});
