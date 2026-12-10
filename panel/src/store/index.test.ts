import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { herClinicLines } from '../domain/clinic';
import type { Invoice, Patient, Session, Task } from '../domain/types';
import { defaultSettings } from './defaults';
import { memoryStorage } from './cache.test';
import type { AppData } from './index';
import type { Op } from './queue';
import { madridDate } from '../domain/verifactu';

// The store against a fake server: what she sees at once, what reaches the server, and how it behaves offline, when the
// server refuses a change, when another device changes something and when another device issues first.

const owner = 'user-a';
const patient = (id: string, name = 'Ana Ruiz'): Patient => ({ id, number: 1, name, status: 'active', dni: '11111111H', modality: 'online', priceCents: 6000, defaultPayment: 'cash', since: '2026-11' });
const session = (id: string, patientId: string, note = ''): Session => ({
  id,
  patientId,
  date: '2026-11-02',
  time: '16:00',
  modality: 'online',
  priceCents: 6000,
  status: 'done',
  payment: 'cash',
  source: 'panel',
  ...(note && { note }),
});

const task = (id: string, text = 'Llamar a la clínica'): Task => ({ id, text, done: false, createdAt: '2026-11-30T09:00:00.000Z' });

const invoice = (series: Invoice['series'], sequence: number, number: string): Invoice => ({
  kind: 'patient',
  patientId: 'p1',
  month: '2026-10',
  // Issued today: the store issues an invoice only on the day it is dated.
  date: madridDate(new Date()),
  billTo: { name: 'Ana Ruiz', taxId: '11111111H' },
  lines: [{ description: 'Sesión', quantity: 1, unitCents: 6000, amountCents: 6000 }],
  totalCents: 6000,
  series,
  sequence,
  year: 2026,
  number,
  issuer: { name: 'Clara Prueba', taxId: '12345678Z', address: 'Calle Mayor 1, Murcia', licence: 'MU-0000' },
  legalText: 'Servicio exento de IVA.',
  ...(series === 'rectification' && {
    corrects: '2026-005',
    rectification: { type: 'R4', reason: 'Corrección de datos de la factura', corrected: { number: '2026-005', date: '2026-10-31', baseCents: 6000, taxCents: 0 } },
  }),
});

const fake = vi.hoisted(() => ({
  server: { patients: [] as Patient[], sessions: [] as Session[], tasks: [] as Task[], invoices: [] as unknown[], records: [] as unknown[], settings: null as unknown, mode: null },
  sent: [] as Op[][],
  /** Errors the next send calls throw, in order. */
  failures: [] as Error[],
  handlers: new Map<string, (payload: unknown) => void>(),
}));

const version = vi.hoisted(() => ({ deployed: 'current' as 'current' | 'new' | 'unknown' }));
vi.mock('../version', async (importOriginal) => ({ ...(await importOriginal<typeof import('../version')>()), versionBeforeIssuing: async () => version.deployed }));

vi.mock('./client', () => ({
  db: () => ({
    channel: () => {
      const channel = {
        on: (type: string, filter: { table?: string }, handler: (payload: unknown) => void) => {
          fake.handlers.set(type === 'system' ? 'system' : filter.table!, handler);
          return channel;
        },
        subscribe: () => channel,
      };
      return channel;
    },
    removeChannel: async () => 'ok',
  }),
}));

vi.mock('./remote', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./remote')>();
  const { applyOps } = await import('./queue');
  return {
    ...actual,
    load: vi.fn(async () => structuredClone(fake.server)),
    createSettings: vi.fn(async (_owner: string, defaults: unknown) => (fake.server.settings = defaults)),
    send: vi.fn(async (_owner: string, ops: Op[]) => {
      const failure = fake.failures.shift();
      if (failure) throw failure;
      fake.sent.push(ops);
      const next = applyOps({ ...fake.server, version: 1, ui: { discreet: false }, verifactu: { mode: 'test', lastHash: null, records: [] } } as unknown as AppData, ops);
      fake.server.patients = next.patients;
      fake.server.sessions = next.sessions;
      fake.server.tasks = next.tasks;
      fake.server.settings = next.settings;
    }),
    issue: vi.fn(),
    restoreInvoices: vi.fn(),
  };
});

const load = async () => {
  vi.resetModules();
  const store = await import('./index');
  const remote = await import('./remote');
  return { ...store, remote };
};
/** Lets queued promises (sends, reloads) run. */
const settle = () => (vi.isFakeTimers() ? vi.advanceTimersByTimeAsync(0) : new Promise((resolve) => setTimeout(resolve, 0)));

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  fake.server = { patients: [], sessions: [], tasks: [], invoices: [], records: [], settings: null, mode: null };
  fake.sent = [];
  fake.failures = [];
  fake.handlers.clear();
  version.deployed = 'current';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('store', () => {
  it('creates a new account with the default settings and lands on the wizard flag', async () => {
    const { openStore, getStatus, getData, remote } = await load();
    openStore(owner);
    expect(getStatus().phase).toBe('loading');
    await settle();
    expect(getStatus().phase).toBe('ready');
    expect(remote.createSettings).toHaveBeenCalledOnce();
    expect(getData().settings.onboarded).toBe(false);
  });

  it('shows a change at once, then sends it', async () => {
    const { openStore, actions, getData, getStatus } = await load();
    openStore(owner);
    await settle();
    actions.savePatient(patient('p1'));
    expect(getData().patients.map((p) => p.id)).toEqual(['p1']);
    expect(getStatus().sync).toBe('saving');
    await settle();
    expect(getStatus().sync).toBe('saved');
    expect(fake.server.patients.map((p) => p.id)).toEqual(['p1']);
  });

  it('sends a row once however often it changed before the send', async () => {
    vi.useFakeTimers();
    const { openStore, actions } = await load();
    fake.server.patients = [patient('p1')];
    openStore(owner);
    await settle();
    const { RemoteError } = await import('./remote');
    // Offline for three tries: each edit's send fails, so the edits wait in the queue together.
    fake.failures.push(...[1, 2, 3].map(() => new RemoteError(0, '', 'offline')));
    for (const note of ['una', 'dos', 'tres']) {
      actions.saveSession(session('s1', 'p1', note));
      await settle();
    }
    expect(fake.sent).toEqual([]);
    // The fourth try comes after the backoff of three failures (8 s).
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fake.sent.flat().filter((op) => op.kind === 'upsert')).toHaveLength(1);
    expect(fake.server.sessions[0].note).toBe('tres');
  });

  it('keeps working offline, keeps the writes on this device and sends them when the server answers again', async () => {
    vi.useFakeTimers();
    const { openStore, closeStore, actions, getData, getStatus, RemoteError } = { ...(await load()), RemoteError: (await import('./remote')).RemoteError };
    openStore(owner);
    await settle();
    fake.failures.push(new RemoteError(0, '', 'Failed to fetch'), new RemoteError(503, '', 'down'));
    actions.savePatient(patient('p1'));
    await settle();
    expect(getStatus().sync).toBe('offline');
    expect(getData().patients).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(`eden.local.${owner}`)!).queue).toHaveLength(1);

    // A reload of the page while still offline starts from this device's copy, the write still queued.
    await closeStore({ forget: false });
    const again = await load();
    again.openStore(owner);
    expect(again.getStatus().phase).toBe('ready');
    expect(again.getData().patients.map((p) => p.id)).toEqual(['p1']);
    await settle();
    expect(again.getStatus().sync).toBe('offline');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(again.getStatus().sync).toBe('saved');
    expect(fake.server.patients.map((p) => p.id)).toEqual(['p1']);
  });

  it('says offline as soon as the browser goes offline, counts what waits, and says saved once it is back and sent', async () => {
    const browser = new EventTarget();
    const network = { onLine: true };
    vi.stubGlobal('navigator', network);
    vi.stubGlobal('addEventListener', browser.addEventListener.bind(browser));
    vi.stubGlobal('removeEventListener', browser.removeEventListener.bind(browser));
    const { openStore, actions, getStatus, getPending, remote } = await load();
    openStore(owner);
    await settle();
    expect(getStatus().sync).toBe('saved');
    network.onLine = false;
    browser.dispatchEvent(new Event('offline'));
    // Before any change of hers: the header says so now, not at her next write.
    expect(getStatus().sync).toBe('offline');
    actions.savePatient(patient('p1'));
    actions.saveSession(session('s1', 'p1'));
    await settle();
    expect(getStatus().sync).toBe('offline');
    expect(getPending()).toBe(2);
    // No request while the browser knows there is no network.
    expect(remote.send).not.toHaveBeenCalled();
    network.onLine = true;
    browser.dispatchEvent(new Event('online'));
    await settle();
    expect(getStatus().sync).toBe('saved');
    expect(getPending()).toBe(0);
    expect(fake.server.sessions.map((s) => s.id)).toEqual(['s1']);
  });

  it('still tries the server now and then while the browser says offline, in case the browser is wrong', async () => {
    vi.useFakeTimers();
    const browser = new EventTarget();
    vi.stubGlobal('navigator', { onLine: false });
    vi.stubGlobal('addEventListener', browser.addEventListener.bind(browser));
    vi.stubGlobal('removeEventListener', browser.removeEventListener.bind(browser));
    const { openStore, actions, getStatus, getPending, remote } = await load();
    openStore(owner);
    await settle();
    actions.savePatient(patient('p1'));
    await settle();
    expect(getStatus().sync).toBe('offline');
    expect(remote.send).not.toHaveBeenCalled();
    // No online event ever comes: a slow try still reaches the server, which answers.
    await vi.advanceTimersByTimeAsync(30_000);
    expect(remote.send).toHaveBeenCalledOnce();
    expect(getPending()).toBe(0);
    expect(getStatus().sync).toBe('saved');
  });

  it('removes a deleted patient\'s documents once Deshacer is no longer offered, after the patient, and never an archived one\'s', async () => {
    const { openStore, actions } = await load();
    fake.server.patients = [patient('p1'), patient('p2', 'Bea')];
    openStore(owner);
    await settle();
    actions.savePatient({ ...patient('p2', 'Bea'), archived: true });
    actions.deletePatient('p1');
    await settle();
    await settle();
    expect(fake.sent.flat().some((op) => op.kind === 'files')).toBe(false);
    // The toast's Deshacer is gone.
    actions.releaseRemovals(['p1']);
    await settle();
    expect(fake.sent.flat().map((op) => [op.kind, 'table' in op ? op.table : op.kind === 'files' ? op.patientId : '']).filter(([kind]) => kind !== 'upsert')).toEqual([
      ['delete', 'patients'],
      ['files', 'p1'],
    ]);
  });

  it('keeps the documents when Deshacer comes before the removal was sent (offline)', async () => {
    vi.useFakeTimers();
    const { openStore, actions, getData } = await load();
    const { RemoteError } = await import('./remote');
    fake.server.patients = [patient('p1')];
    fake.server.sessions = [session('s1', 'p1')];
    openStore(owner);
    await settle();
    fake.failures.push(new RemoteError(0, '', 'Failed to fetch'));
    const removed = actions.deletePatient('p1');
    await settle();
    actions.restoreDeleted(removed);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fake.sent.flat().some((op) => op.kind === 'files')).toBe(false);
    expect(getData().patients.map((p) => p.id)).toEqual(['p1']);
    expect(fake.server.sessions.map((s) => s.id)).toEqual(['s1']);
  });

  it('keeps the documents when Deshacer comes after the delete reached the server', async () => {
    const { openStore, actions } = await load();
    fake.server.patients = [patient('p1')];
    openStore(owner);
    await settle();
    const removed = actions.deletePatient('p1');
    await settle();
    expect(fake.server.patients).toEqual([]);
    actions.restoreDeleted(removed);
    await settle();
    expect(fake.sent.flat().some((op) => op.kind === 'files')).toBe(false);
    expect(fake.server.patients.map((p) => p.id)).toEqual(['p1']);
    // A toast whose Deshacer was used never says it is done; were it to, nothing is held for p1 any more.
    actions.releaseRemovals(['p1']);
    await settle();
    expect(fake.sent.flat().some((op) => op.kind === 'files')).toBe(false);
  });

  it('sends a removal held for Deshacer when the page goes before the offer does', async () => {
    const first = await load();
    fake.server.patients = [patient('p1')];
    first.openStore(owner);
    await settle();
    first.actions.deletePatient('p1');
    await settle();
    expect(JSON.parse(localStorage.getItem(`eden.local.${owner}`)!).heldRemovals).toEqual(['p1']);
    // The page is closed without a word to the store: the next open sends it.
    const again = await load();
    again.openStore(owner);
    await settle();
    await settle();
    expect(fake.sent.flat().filter((op) => op.kind === 'files')).toEqual([{ kind: 'files', patientId: 'p1' }]);
  });

  it('keeps the documents of the patients a copy drops when Deshacer brings them back, even with the import already sent', async () => {
    fake.server.patients = [patient('p1'), patient('p2', 'Bea')];
    const { openStore, actions, getData } = await load();
    openStore(owner);
    await settle();
    const before = getData();
    await actions.importBackup({ ...before, patients: [patient('p2', 'Bea')], sessions: [] });
    await settle();
    await settle();
    expect(fake.server.patients.map((p) => p.id)).toEqual(['p2']);
    // Deshacer, as Ajustes > Datos offers it: the import again, with her data from before.
    const undone = await actions.importBackup(before);
    await settle();
    await settle();
    expect(fake.sent.flat().filter((op) => op.kind === 'files')).toEqual([]);
    expect(fake.server.patients.map((p) => p.id).sort()).toEqual(['p1', 'p2']);
    // Her first toast never says it is done once Deshacer was used; the undo's own removals go at once.
    actions.releaseRemovals(undone.dropped);
    await settle();
    expect(fake.sent.flat().filter((op) => op.kind === 'files')).toEqual([]);
  });

  it('removes the documents of the patients a restored copy drops, after their delete, and of no patient it keeps', async () => {
    fake.server.patients = [patient('p1'), patient('p2', 'Bea'), patient('p3', 'Carla')];
    fake.server.invoices = [invoice('general', 1, '2026-001')];
    const { openStore, actions, getData } = await load();
    openStore(owner);
    await settle();
    const { dropped } = await actions.importBackup({ ...getData(), patients: [patient('p2', 'Bea')], sessions: [] });
    await settle();
    expect(dropped).toEqual(['p3']);
    expect(fake.sent.flat().some((op) => op.kind === 'files')).toBe(false);
    // The toast's Deshacer is gone.
    actions.releaseRemovals(dropped);
    await settle();
    await settle();
    const sent = fake.sent.flat();
    // p1 is named by an invoice and stays; p3 is not in the copy and goes, with their documents.
    expect(sent.filter((op) => op.kind === 'files')).toEqual([{ kind: 'files', patientId: 'p3' }]);
    expect(sent.findIndex((op) => op.kind === 'delete' && op.table === 'patients' && op.id === 'p3')).toBeLessThan(sent.findIndex((op) => op.kind === 'files'));
    expect(fake.server.patients.map((p) => p.id).sort()).toEqual(['p1', 'p2']);
  });

  it('keeps a document removal storage refuses for good where she sees it, on this device too, until a retry removes them', async () => {
    const { openStore, closeStore, actions, getStatus, getData } = await load();
    const { RemoteError } = await import('./remote');
    fake.server.patients = [patient('p1'), patient('p2', 'Bea')];
    openStore(owner);
    await settle();
    // The patient's delete lands; storage then refuses their documents (403, not a connection problem).
    fake.failures.push(undefined as unknown as Error, new RemoteError(403, 'storage', 'No se pudieron eliminar los documentos'));
    actions.deletePatient('p1');
    actions.releaseRemovals(['p1']);
    await settle();
    await settle();
    expect(getStatus().unremovedFiles).toEqual(['p1']);
    expect(getStatus().sync).toBe('saved');
    // Nothing else is held back by it, and nothing reloads over her data.
    actions.savePatient(patient('p3', 'Carla'));
    await settle();
    expect(fake.server.patients.map((p) => p.id)).toEqual(['p2', 'p3']);
    expect(getData().patients.map((p) => p.id)).toEqual(['p2', 'p3']);
    // Still listed after she closes and opens the panel on this device.
    await closeStore({ forget: false });
    const again = await load();
    again.openStore(owner);
    await settle();
    expect(again.getStatus().unremovedFiles).toEqual(['p1']);
    fake.sent = [];
    again.actions.retryFileRemovals();
    await settle();
    await settle();
    expect(fake.sent.flat()).toEqual([{ kind: 'files', patientId: 'p1' }]);
    expect(again.getStatus().unremovedFiles).toEqual([]);
    expect(JSON.parse(localStorage.getItem(`eden.local.${owner}`)!).unremovedFiles).toEqual([]);
  });

  it('drops a change the server refuses for good, says so and takes the server version', async () => {
    const { openStore, actions, getData, getStatus } = await load();
    const { RemoteError } = await import('./remote');
    fake.server.patients = [patient('p1')];
    openStore(owner);
    await settle();
    fake.failures.push(new RemoteError(409, '23503', 'patient p1 has issued invoices'));
    actions.deletePatient('p1');
    expect(getData().patients).toEqual([]);
    await settle();
    await settle();
    expect(getStatus().notice).toMatch(/no se pudo guardar/);
    expect(getData().patients.map((p) => p.id)).toEqual(['p1']);
  });

  it('follows another device, but never over a change of its own still on the way', async () => {
    const { openStore, actions, getData } = await load();
    const { RemoteError } = await import('./remote');
    openStore(owner);
    await settle();
    fake.handlers.get('patients')!({ eventType: 'INSERT', new: { owner, id: 'p2', data: patient('p2', 'Bea') }, old: {} });
    expect(getData().patients.map((p) => p.name)).toEqual(['Bea']);
    fake.handlers.get('patients')!({ eventType: 'INSERT', new: { owner: 'user-b', id: 'p3', data: patient('p3') }, old: {} });
    expect(getData().patients).toHaveLength(1);

    fake.failures.push(new RemoteError(0, '', 'offline'));
    actions.savePatient(patient('p2', 'Bea (mía)'));
    await settle();
    fake.handlers.get('patients')!({ eventType: 'UPDATE', new: { owner, id: 'p2', data: patient('p2', 'Bea (del móvil)') }, old: {} });
    expect(getData().patients[0].name).toBe('Bea (mía)');
    fake.handlers.get('patients')!({ eventType: 'DELETE', new: {}, old: { owner, id: 'p2' } });
    expect(getData().patients).toHaveLength(1);
  });

  it('reads everything again once Realtime says changes flow, catching what changed before', async () => {
    const { openStore, getData } = await load();
    openStore(owner);
    await settle();
    fake.server.patients = [patient('p9', 'Del portátil')];
    fake.handlers.get('system')!({ extension: 'postgres_changes', status: 'ok', message: 'Subscribed to PostgreSQL' });
    await settle();
    expect(getData().patients.map((p) => p.name)).toEqual(['Del portátil']);
  });

  it('asks her to review the month when another device issued first', async () => {
    const { openStore, actions, StoreError, remote } = await load();
    const { RemoteError } = await import('./remote');
    openStore(owner);
    await settle();
    vi.mocked(remote.issue).mockRejectedValueOnce(new RemoteError(409, 'PT409', 'conflict'));
    const loads = vi.mocked(remote.load).mock.calls.length;
    await expect(actions.issueInvoices([])).rejects.toEqual(new StoreError('Otra sesión acaba de emitir facturas; vuelve a revisar el mes'));
    expect(vi.mocked(remote.load).mock.calls.length).toBeGreaterThan(loads);
  });

  it('refuses to issue from a copy older than the deployed panel, and says to reload', async () => {
    const numbering = { prefix: '', includeYear: true, digits: 3, yearlyReset: true, last: { year: 2026, sequence: 5 } };
    fake.server.settings = { ...defaultSettings(), numbering };
    const { openStore, actions, getData, remote, StoreError } = await load();
    const { newVersionText } = await import('../version');
    openStore(owner);
    await settle();
    version.deployed = 'new';
    await expect(actions.issueInvoices([invoice('general', 6, '2026-006')])).rejects.toEqual(new StoreError(newVersionText));
    version.deployed = 'unknown';
    await expect(actions.issueInvoices([invoice('general', 6, '2026-006')])).rejects.toBeInstanceOf(StoreError);
    expect(remote.issue).not.toHaveBeenCalled();
    expect(getData().invoices).toEqual([]);
    version.deployed = 'current';
    await actions.issueInvoices([invoice('general', 6, '2026-006')]);
    expect(remote.issue).toHaveBeenCalledOnce();
  });

  it('issues stating the last number of every series the run uses, writing no settings of its own first', async () => {
    const numbering = { prefix: '', includeYear: true, digits: 3, yearlyReset: true, last: { year: 2026, sequence: 5 } };
    // A new account's settings hold the rectificativas' series from the start (defaults.ts).
    fake.server.settings = { ...defaultSettings(), numbering, rectificationNumbering: { ...numbering, prefix: 'R', last: null } };
    const { openStore, actions, getData, remote } = await load();
    openStore(owner);
    await settle();
    await actions.issueInvoices([invoice('general', 6, '2026-006'), invoice('rectification', 1, 'R2026-001')]);
    expect(fake.sent.flat().filter((op) => op.kind === 'settings')).toEqual([]);
    expect(vi.mocked(remote.issue).mock.calls[0][0].expectedLast).toEqual({ general: { year: 2026, sequence: 5 }, rectification: null });
    expect(getData().settings.numbering.last).toEqual({ year: 2026, sequence: 6 });
    expect(getData().settings.rectificationNumbering?.last).toEqual({ year: 2026, sequence: 1 });
    expect(getData().invoices.map((i) => i.number)).toEqual(['2026-006', 'R2026-001']);
  });

  it('keeps all three of her series when a copy comes into an account with invoices', async () => {
    const series = (prefix: string, sequence: number) => ({ prefix, includeYear: true, digits: 3, yearlyReset: true, last: { year: 2026, sequence } });
    const hers = { numbering: series('', 6), rectificationNumbering: series('R', 2), clinic: { enabled: true, name: 'Clínica', taxId: 'B00000000', lines: herClinicLines(), retentionPercent: 15, numbering: series('C', 3) } };
    fake.server.settings = { ...defaultSettings(), ...hers };
    fake.server.invoices = [invoice('general', 6, '2026-006')];
    const { openStore, actions, getData } = await load();
    openStore(owner);
    await settle();
    const copy: AppData = { ...getData(), patients: [patient('p1')], sessions: [], invoices: [], settings: { ...getData().settings, numbering: series('', 40), rectificationNumbering: series('R', 9), clinic: null, legalText: 'De la copia' } };
    expect(await actions.importBackup(copy)).toEqual({ invoices: 0, dropped: [] });
    const { numbering, rectificationNumbering, clinic, legalText } = getData().settings;
    expect({ numbering, rectificationNumbering, clinic }).toEqual(hers);
    expect(legalText).toBe('De la copia');
    await settle();
    expect(fake.server.settings).toMatchObject(hers);
  });

  it('never sends where a series with invoices stands, so a form opened before a run cannot rewind it', async () => {
    const numbering = { prefix: '', includeYear: true, digits: 3, yearlyReset: true, last: { year: 2026, sequence: 6 } };
    fake.server.settings = { ...defaultSettings(), numbering };
    fake.server.invoices = [invoice('general', 5, '2026-005'), invoice('general', 6, '2026-006')];
    const { openStore, actions, getData } = await load();
    openStore(owner);
    await settle();
    // Facturación's draft still says 4: she only changed the digits.
    actions.saveSettings({ numbering: { ...numbering, digits: 4, last: { year: 2026, sequence: 4 } } });
    expect(getData().settings.numbering).toEqual({ ...numbering, digits: 4 });
    await settle();
    expect(fake.sent.flat().filter((op) => op.kind === 'settings')).toEqual([{ kind: 'settings', patch: { numbering: { prefix: '', includeYear: true, digits: 4, yearlyReset: true } } }]);
    expect(fake.server.settings).toMatchObject({ numbering: { ...numbering, digits: 4 } });
  });

  it('takes a copy without rewinding a series another device issued in meanwhile', async () => {
    const numbering = (sequence: number | null) => ({ prefix: '', includeYear: true, digits: 3, yearlyReset: true, last: sequence === null ? null : { year: 2026, sequence } });
    fake.server.settings = { ...defaultSettings(), numbering: numbering(null) };
    const { openStore, actions, getData } = await load();
    openStore(owner);
    await settle();
    // The phone issues two invoices; this device has not heard yet and imports a copy saved before them.
    fake.server.invoices = [invoice('general', 1, '2026-001'), invoice('general', 2, '2026-002')];
    const copy: AppData = { ...getData(), patients: [patient('p1')], sessions: [], invoices: [], settings: { ...getData().settings, numbering: numbering(null) } };
    await actions.importBackup(copy);
    await settle();
    expect(fake.server.settings).toMatchObject({ numbering: numbering(2) });
  });

  it('issues invoices only on the day they are dated, the day their records are generated', async () => {
    const { openStore, actions, StoreError, remote } = await load();
    openStore(owner);
    await settle();
    await expect(actions.issueInvoices([{ ...invoice('general', 1, '2026-001'), date: '2026-10-31' }])).rejects.toEqual(new StoreError('Ha cambiado el día: vuelve a revisar las facturas.'));
    expect(remote.issue).not.toHaveBeenCalled();
  });

  it('does not issue while changes wait to be sent', async () => {
    const { openStore, actions, remote } = await load();
    const { RemoteError } = await import('./remote');
    openStore(owner);
    await settle();
    fake.failures.push(new RemoteError(0, '', 'offline'), new RemoteError(0, '', 'offline'));
    actions.saveSettings({ onboarded: true });
    await expect(actions.issueInvoices([])).rejects.toThrow('Sin conexión');
    expect(remote.issue).not.toHaveBeenCalled();
  });

  it('shows names as initials after a fresh sign-in when she chose that', async () => {
    fake.server.settings = { security: { discreetByDefault: true, autoLockMinutes: 15 } };
    const { openStore, getData } = await load();
    openStore(owner);
    await settle();
    expect(getData().ui.discreet).toBe(true);
  });

  it('keeps her tasks like her patients: shown at once, sent, deleted, and followed from her other device only', async () => {
    const { openStore, actions, getData } = await load();
    openStore(owner);
    await settle();
    actions.saveTask(task('t1'));
    expect(getData().tasks.map((t) => t.text)).toEqual(['Llamar a la clínica']);
    await settle();
    expect(fake.server.tasks.map((t) => t.id)).toEqual(['t1']);
    expect(fake.sent.flat()).toContainEqual({ kind: 'upsert', table: 'tasks', row: task('t1') });

    fake.handlers.get('tasks')!({ eventType: 'INSERT', new: { owner, id: 't2', data: task('t2', 'Desde el móvil') }, old: {} });
    fake.handlers.get('tasks')!({ eventType: 'INSERT', new: { owner: 'user-b', id: 't3', data: task('t3', 'De otra cuenta') }, old: {} });
    expect(getData().tasks.map((t) => t.text)).toEqual(['Llamar a la clínica', 'Desde el móvil']);

    actions.deleteTask('t1');
    expect(getData().tasks.map((t) => t.id)).toEqual(['t2']);
    await settle();
    expect(fake.sent.flat()).toContainEqual({ kind: 'delete', table: 'tasks', id: 't1' });
    expect(fake.server.tasks).toEqual([]);
  });

  it('opens a copy this device kept from before tasks with none, keeping its unsent writes', async () => {
    const { openStore, getData } = await load();
    fake.server.tasks = [task('t1')];
    const old = { data: { ...structuredClone(fake.server), version: 1, verifactu: { mode: 'test', lastHash: null, records: [] }, settings: defaultSettings(), ui: { discreet: false } }, queue: [{ kind: 'upsert', table: 'patients', row: patient('p1') }] };
    delete (old.data as { tasks?: unknown }).tasks;
    localStorage.setItem(`eden.local.${owner}`, JSON.stringify(old));
    openStore(owner);
    expect(getData().tasks).toEqual([]);
    expect(getData().patients.map((p) => p.id)).toEqual([]);
    await settle();
    expect(getData().tasks.map((t) => t.id)).toEqual(['t1']);
    expect(fake.server.patients.map((p) => p.id)).toEqual(['p1']);
  });

  it('restores the tasks of a copy, and leaves hers when the copy is from before tasks', async () => {
    fake.server.tasks = [task('t1'), task('t2')];
    const { openStore, actions, getData } = await load();
    openStore(owner);
    await settle();
    const { tasks: _hers, ...older } = { ...getData(), patients: [patient('p1')] };
    await actions.importBackup(older as AppData);
    expect(getData().tasks.map((t) => t.id)).toEqual(['t1', 't2']);
    await actions.importBackup({ ...getData(), tasks: [task('t9', 'De la copia')] });
    expect(getData().tasks.map((t) => t.id)).toEqual(['t9']);
    await settle();
    expect(fake.server.tasks.map((t) => t.id)).toEqual(['t9']);
  });

  it('asks for a reminder again once a reminded session moves, and keeps it when nothing moved', async () => {
    const { openStore, actions, getData } = await load();
    openStore(owner);
    await settle();
    const reminded = { ...session('s1', 'p1'), status: 'upcoming' as const, payment: null, remindedAt: '2026-11-01T09:00:00.000Z', reminderChannel: 'whatsapp' as const };
    actions.saveSession(reminded);
    actions.updateSession('s1', { note: 'Trae el informe' });
    expect(getData().sessions[0].remindedAt).toBe(reminded.remindedAt);
    actions.updateSession('s1', { time: '17:00' });
    expect(getData().sessions[0]).not.toHaveProperty('remindedAt');
    expect(getData().sessions[0]).not.toHaveProperty('reminderChannel');
  });

  it('forgets her data on this device at sign-out, but not the writes still unsent', async () => {
    const { openStore, closeStore, actions } = await load();
    const { RemoteError } = await import('./remote');
    openStore(owner);
    await settle();
    fake.failures.push(new RemoteError(0, '', 'offline'), new RemoteError(0, '', 'offline'));
    actions.savePatient(patient('p1'));
    await settle();
    await closeStore({ forget: true });
    expect(JSON.parse(localStorage.getItem(`eden.local.${owner}`)!)).toEqual({ data: null, queue: [{ kind: 'upsert', table: 'patients', row: patient('p1') }], unremovedFiles: [], heldRemovals: [] });
  });
});
