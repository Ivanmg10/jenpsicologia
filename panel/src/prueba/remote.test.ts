import { expect, expectTypeOf, it, vi } from 'vitest';
import { buildMonthInvoices } from '../domain/invoices';
import { nextSequence } from '../domain/numbering';
import { madridDate, registerInvoices, verifyChain } from '../domain/verifactu';
import type { AppData } from '../store';
import { db } from './client';
import * as connectors from './connectors';
import * as files from './files';
import * as remote from './remote';

const storage = vi.hoisted(() => new Map<string, unknown>());
vi.mock('../../../src/blog/prueba', () => ({
  leer: async (key: string) => structuredClone(storage.get(key)),
  guardar: async (key: string, value: unknown) => storage.set(key, structuredClone(value)),
  borrar: async (key: string) => storage.delete(key),
  claves: async () => [...storage.keys()],
}));

it('implements the same store and connector operations', () => {
  expectTypeOf(remote).toMatchTypeOf<typeof import('../store/remote')>();
  expectTypeOf(files).toMatchTypeOf<typeof import('../store/files')>();
  expectTypeOf(connectors).toMatchTypeOf<typeof import('../connectors/client')>();
});

it('keeps sign-in local and refuses Google and Notion', async () => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key),
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  try {
    const { auth } = db();
    expect((await auth.getSession()).data.session?.user.id).toBe('prueba');
    await auth.signOut();
    expect((await auth.getSession()).data.session).toBeNull();
    await auth.signInWithPassword({ email: 'prueba@example.com', password: 'a' });
    expect((await auth.getSession()).data.session?.user.id).toBe('prueba');
    expect((await auth.signInWithOAuth({ provider: 'google' })).error?.message).toBe('En esta prueba no se puede conectar');
    for (const name of ['google-connect', 'notion-connect']) {
      await expect(connectors.callFunction(name)).rejects.toThrow('En esta prueba no se puede conectar');
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

it('keeps documents in the preview and removes them with their patient', async () => {
  const file = new File(['abc'], 'informe.pdf', { type: 'application/pdf' });
  const saved = await files.uploadFile('uno', file);
  expect(await files.listFiles('uno')).toEqual([saved]);
  expect(await files.downloadAllFiles()).toEqual([{ name: 'informe.pdf', patientId: 'uno', bytes: new TextEncoder().encode('abc') }]);
  await files.removePatientFiles('prueba', 'uno');
  expect(await files.listFiles('uno')).toEqual([]);
});

it('saves edits, extends the seeded chain and refuses stale hashes and numbers', async () => {
  const initial = await remote.load('prueba');
  expect(initial.invoices.length).toBeGreaterThan(0);
  expect(initial.records).toHaveLength(initial.invoices.length);
  const row = { id: 't', text: 'Tarea', done: false, createdAt: new Date().toISOString() };
  await remote.send('prueba', [{ kind: 'upsert', table: 'tasks', row }]);
  expect((await remote.load('prueba')).tasks).toContainEqual(row);

  const data = storage.get('panel') as AppData;
  const now = new Date();
  const date = madridDate(now);
  const month = new Date(Date.parse(date.slice(0, 7) + '-01') - 86400000).toISOString().slice(0, 7);
  const known = new Set(data.invoices.map((i) => i.patientId));
  const run = buildMonthInvoices(data.patients, data.sessions.filter((s) => known.has(s.patientId)), month, data.settings, date);
  if (run.status === 'blocked') throw new Error('blocked');
  expect(run.invoices.length).toBeGreaterThan(1);
  let state = data.verifactu;
  let last = data.settings.numbering.last;
  for (const invoice of run.invoices.slice(0, 2)) {
    const next = await registerInvoices(state, [invoice], data.settings, now);
    const request = { invoices: next.invoices, records: next.state.records.slice(-1), expectedHash: state.lastHash, expectedLast: { general: last } };
    await remote.issue(request);
    state = next.state;
    await expect(remote.issue(request)).rejects.toMatchObject({ status: 409, code: 'PT409' });
    await expect(remote.issue({ ...request, expectedHash: state.lastHash })).rejects.toMatchObject({ code: 'PT409' });
    last = { sequence: invoice.sequence, year: invoice.year };
  }
  const saved = storage.get('panel') as AppData;
  expect(saved.settings.numbering.last).toEqual(last);
  expect(nextSequence(saved.settings.numbering, last!.year)).toBe(last!.sequence + 1);
  expect(await verifyChain(saved.verifactu)).toMatchObject({ ok: true, count: initial.records.length + 2 });
});
