import { guardar, leer } from '../../../src/blog/prueba';
import { advanceSeries, keepIssuedSeries, seriesNumbering } from '../domain/numbering';
import type { Invoice, Settings } from '../domain/types';
import { registerInvoices, type VerifactuRecord } from '../domain/verifactu';
import type { AppData } from '../store';
import { applyOps, type Op } from '../store/queue';
import type { IssueRequest, Snapshot } from '../store/remote';
import { seed } from '../store/seed';
import { removePatientFiles } from './files';
export type { IssueRequest, Snapshot };

export class RemoteError extends Error {
  readonly retryable = false;
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

// Read inside the lock so two tabs cannot issue the same invoice.
async function practice() {
  const saved = await leer<AppData>('panel');
  if (saved) return saved;
  const now = new Date();
  const data = seed(now);
  const { invoices, state } = await registerInvoices(data.verifactu, data.invoices, data.settings, now);
  data.settings.security = { discreetByDefault: false, autoLockMinutes: null };
  const fresh = { ...data, invoices, verifactu: state };
  await guardar('panel', fresh);
  return fresh;
}

const locked = <T>(run: (data: AppData) => Promise<T>) =>
  navigator.locks.request('eden-prueba-panel', async () => run(await practice()));

export async function load(_owner: string): Promise<Snapshot> {
  return locked(async ({ patients, sessions, tasks, invoices, settings, verifactu }) =>
    ({ patients, sessions, tasks, invoices, settings, records: verifactu.records, mode: verifactu.mode }));
}

export async function createSettings(_owner: string, _defaults: Settings): Promise<Partial<Settings>> {
  return locked(async (data) => data.settings);
}

export async function send(owner: string, ops: Op[]): Promise<void> {
  await locked(async (data) => {
    for (const op of ops) {
      if (op.kind === 'delete' && op.table === 'patients' && data.invoices.some((i) => i.patientId === op.id)) {
        throw new RemoteError(409, '23503', 'invoiced');
      }
      if (op.kind === 'files' && !data.patients.some((p) => p.id === op.patientId)) await removePatientFiles(owner, op.patientId);
    }
    await guardar('panel', applyOps(data, ops));
  });
}

export async function issue({ expectedHash, expectedLast, invoices, records }: IssueRequest): Promise<void> {
  await locked(async (data) => {
    const moved = invoices.some(({ series }) => {
      const actual = seriesNumbering(data.settings, series).last;
      return actual?.sequence !== expectedLast[series]?.sequence || actual?.year !== expectedLast[series]?.year;
    });
    if (moved || data.verifactu.lastHash !== expectedHash) throw new RemoteError(409, 'PT409', 'moved');
    const all = [...data.verifactu.records, ...records];
    await guardar('panel', {
      ...data, invoices: [...data.invoices, ...invoices], settings: advanceSeries(data.settings, invoices),
      verifactu: { ...data.verifactu, records: all, lastHash: all.at(-1)?.Huella ?? null },
    });
  });
}

export async function restoreInvoices(invoices: Invoice[], records: VerifactuRecord[]): Promise<void> {
  await locked(async (data) => {
    if (data.invoices.length) throw new RemoteError(409, 'PT409', 'not empty');
    await guardar('panel', {
      ...data, invoices, settings: keepIssuedSeries(data.settings, invoices),
      verifactu: { ...data.verifactu, records, lastHash: records.at(-1)?.Huella ?? null },
    });
  });
}
