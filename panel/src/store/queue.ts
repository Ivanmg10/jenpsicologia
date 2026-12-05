import { keepIssuedSeries } from '../domain/numbering';
import type { Patient, Session, Settings, Task } from '../domain/types';
import type { VerifactuState } from '../domain/verifactu';
import type { AppData } from './index';

// The writes this device still owes the server, oldest first. Each one is self-contained (a whole row, an id, a
// settings patch), so the queue survives a reload or a day offline and replays onto any fresh copy of the data.

export type Op =
  | { kind: 'upsert'; table: 'patients'; row: Patient }
  | { kind: 'upsert'; table: 'sessions'; row: Session }
  | { kind: 'upsert'; table: 'tasks'; row: Task }
  | { kind: 'delete'; table: 'patients' | 'sessions' | 'tasks'; id: string }
  | { kind: 'settings'; patch: Partial<Settings> }
  | { kind: 'mode'; mode: VerifactuState['mode'] }
  /** Remove a deleted patient's documents from storage (files.ts); sent after the patient's delete. */
  | { kind: 'files'; patientId: string };

export const opKey = (op: Op): string =>
  op.kind === 'upsert' ? `${op.table}:${op.row.id}` : op.kind === 'delete' ? `${op.table}:${op.id}` : op.kind === 'files' ? `files:${op.patientId}` : op.kind;

/**
 * The queue with `op` added. The first `inFlight` ops are being sent and stay as they are; among the rest, an older op
 * on the same row gives way to the new one, and settings patches merge, so a row is sent once however often it changed.
 * A patient's delete stays before their re-creation: on the server it also deletes the sessions they had.
 */
export function enqueue(queue: Op[], op: Op, inFlight: number): Op[] {
  const sending = queue.slice(0, inFlight);
  const waiting = queue.slice(inFlight);
  if (op.kind === 'settings') {
    const merged = waiting.map((o) => (o.kind === 'settings' ? { ...o, patch: { ...o.patch, ...op.patch } } : o));
    return [...sending, ...(waiting.some((o) => o.kind === 'settings') ? merged : [...waiting, op])];
  }
  const key = opKey(op);
  const cascades = (o: Op) => o.kind === 'delete' && o.table === 'patients' && op.kind !== 'delete';
  return [...sending, ...waiting.filter((o) => opKey(o) !== key || cascades(o)), op];
}

/** How many ops from the head go in the next request: consecutive row writes of one kind and table, or one op. */
export function batchSize(queue: Op[]): number {
  const [first] = queue;
  if (!first) return 0;
  if (first.kind !== 'upsert' && first.kind !== 'delete') return 1;
  // Deletes go as ids in the URL, so fewer of them fit in one request.
  const max = first.kind === 'upsert' ? 500 : 100;
  let n = 1;
  while (n < queue.length && n < max && queue[n].kind === first.kind && (queue[n] as { table: string }).table === first.table) n++;
  return n;
}

const put = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

/** `data` with the ops applied in order, as the server will have it once they land (a patient takes their sessions). */
export function applyOps(data: AppData, ops: Op[]): AppData {
  return ops.reduce((d, op): AppData => {
    switch (op.kind) {
      case 'upsert':
        return op.table === 'patients' ? { ...d, patients: put(d.patients, op.row) } : op.table === 'sessions' ? { ...d, sessions: put(d.sessions, op.row) } : { ...d, tasks: put(d.tasks, op.row) };
      case 'delete':
        return op.table === 'patients'
          ? { ...d, patients: d.patients.filter((p) => p.id !== op.id), sessions: d.sessions.filter((s) => s.patientId !== op.id) }
          : op.table === 'sessions'
            ? { ...d, sessions: d.sessions.filter((s) => s.id !== op.id) }
            : { ...d, tasks: d.tasks.filter((t) => t.id !== op.id) };
      case 'settings':
        // As the server keeps them: a series with issued invoices stays at its latest one.
        return { ...d, settings: keepIssuedSeries({ ...d.settings, ...op.patch }, d.invoices) };
      case 'mode':
        return { ...d, verifactu: { ...d.verifactu, mode: op.mode } };
      case 'files':
        // Documents are not part of the data this device keeps.
        return d;
    }
  }, data);
}
