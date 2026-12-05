import type { Invoice, Numbering, Patient, Session, Settings, Task } from '../domain/types';
import type { VerifactuRecord, VerifactuState } from '../domain/verifactu';
import { db } from './client';
import { FileError, removePatientFiles } from './files';
import type { Op } from './queue';

// The server side of the store: reading her whole practice, sending queued writes, issuing and restoring invoices.
// Tables and functions: supabase/migrations/20261124150000_core.sql (tasks: 20261130120000_tasks.sql).

/** A failed call. Retryable means the server was not reached or not able (offline, a timeout, a 5xx): try again later. */
export class RemoteError extends Error {
  readonly retryable: boolean;
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'RemoteError';
    // 401: an expired token the client refreshes before the next try.
    this.retryable = status === 0 || status === 401 || status === 408 || status === 429 || status >= 500;
  }
}

interface Result<T> {
  data: T | null;
  error: { code?: string; message: string } | null;
  status: number;
}

function unwrap<T>({ data, error, status }: Result<T>): T {
  if (error) throw new RemoteError(status, error.code ?? '', error.message);
  return data as T;
}

export interface Snapshot {
  patients: Patient[];
  sessions: Session[];
  tasks: Task[];
  invoices: Invoice[];
  records: VerifactuRecord[];
  /** Null for a brand-new account. */
  settings: Partial<Settings> | null;
  mode: VerifactuState['mode'] | null;
}

/** Every row of a table, page after page, whatever the project's row limit per request. */
async function all<T>(owner: string, table: string, order: string): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const result = await db().from(table).select('data', { count: 'exact' }).eq('owner', owner).order(order).range(rows.length, rows.length + 999);
    const page = unwrap<{ data: T }[]>(result);
    rows.push(...page.map((row) => row.data));
    if (page.length === 0 || rows.length >= (result.count ?? 0)) return rows;
  }
}

export async function load(owner: string): Promise<Snapshot> {
  const [patients, sessions, tasks, invoices, records, settings] = await Promise.all([
    all<Patient>(owner, 'patients', 'id'),
    all<Session>(owner, 'sessions', 'id'),
    all<Task>(owner, 'tasks', 'id'),
    all<Invoice>(owner, 'invoices', 'position'),
    all<VerifactuRecord>(owner, 'verifactu_records', 'seq'),
    db().from('settings').select('data, verifactu_mode').eq('owner', owner).maybeSingle().then(unwrap<{ data: Settings; verifactu_mode: string | null } | null>),
  ]);
  return { patients, sessions, tasks, invoices, records, settings: settings?.data ?? null, mode: (settings?.verifactu_mode as VerifactuState['mode'] | null) ?? null };
}

/** Creates her settings row from `defaults` unless another device just did; returns what is stored. */
export async function createSettings(owner: string, defaults: Settings): Promise<Partial<Settings>> {
  unwrap(await db().from('settings').upsert({ owner, data: defaults }, { onConflict: 'owner', ignoreDuplicates: true }));
  return unwrap<{ data: Settings }>(await db().from('settings').select('data').eq('owner', owner).single()).data;
}

/** Sends the ops that form one request (queue.ts batchSize). */
export async function send(owner: string, ops: Op[]): Promise<void> {
  const [first] = ops;
  switch (first.kind) {
    case 'upsert': {
      const rows = ops.map((op) => ({ owner, id: (op as Extract<Op, { kind: 'upsert' }>).row.id, data: (op as Extract<Op, { kind: 'upsert' }>).row }));
      unwrap(await db().from(first.table).upsert(rows, { onConflict: 'owner,id' }));
      return;
    }
    case 'delete': {
      const ids = ops.map((op) => (op as Extract<Op, { kind: 'delete' }>).id);
      unwrap(await db().from(first.table).delete().eq('owner', owner).in('id', ids));
      return;
    }
    case 'settings':
      unwrap(await db().rpc('save_settings', { patch: first.patch }));
      return;
    case 'mode':
      unwrap(await db().from('settings').update({ verifactu_mode: first.mode }).eq('owner', owner));
      return;
    case 'files': {
      // Only once the patient is gone from the server: a delete it refused (another device had just invoiced them, so the
      // patient stays) keeps their documents too.
      const kept = unwrap<{ id: string }[]>(await db().from('patients').select('id').eq('owner', owner).eq('id', first.patientId));
      if (kept.length) return;
      try {
        await removePatientFiles(owner, first.patientId);
      } catch (error) {
        if (error instanceof FileError) throw new RemoteError(error.status, 'storage', error.message);
        throw error;
      }
      return;
    }
  }
}

export interface IssueRequest {
  /** The last number of every series the run uses, as this device read it. */
  expectedLast: Partial<Record<Invoice['series'], Numbering['last']>>;
  expectedHash: string | null;
  invoices: Invoice[];
  records: VerifactuRecord[];
}

/** issue_invoices: all or nothing; a RemoteError with code PT409 when another device moved the numbering or chain. */
export async function issue({ expectedLast, expectedHash, invoices, records }: IssueRequest): Promise<void> {
  unwrap(await db().rpc('issue_invoices', { expected_last: expectedLast, expected_hash: expectedHash, invoices, records }));
}

/** restore_invoices: a copy's invoices and chain into an account that has none (PT409 otherwise). */
export async function restoreInvoices(invoices: Invoice[], records: VerifactuRecord[]): Promise<void> {
  unwrap(await db().rpc('restore_invoices', { invoices, records }));
}
