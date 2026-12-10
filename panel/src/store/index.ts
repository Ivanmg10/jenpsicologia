import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { advanceSeries, seriesNumbering, withoutIssuedLast, withSeries } from '../domain/numbering';
import type { Invoice, Patient, Session, Settings, Task } from '../domain/types';
import { initialVerifactuState, madridDate, registerInvoices, type VerifactuState } from '../domain/verifactu';
import { newVersionText, versionBeforeIssuing } from '../version';
import { cache } from './cache';
import { db } from './client';
import { defaultSettings, readSettings } from './defaults';
import { movedSinceReminder } from '../domain/reminders';
import { applyOps, batchSize, enqueue, opKey, type Op } from './queue';
import * as remote from './remote';
import { RemoteError } from './remote';

// The panel's one store. Screens read with useData(selector) and change data only through `actions`. Her data lives in
// her Supabase project; this device keeps a copy (cache.ts) to open at once and to keep working offline, applies every
// change immediately, sends it in the background (queue.ts) and follows what her other devices change (Realtime).

export interface AppData {
  version: 1;
  patients: Patient[];
  sessions: Session[];
  /** Her own to-do list (Hoy > Mis tareas). A copy or cache from before tasks has none: read it with withTasks. */
  tasks: Task[];
  /** Issued invoices; never edited, only corrected by a new one. */
  invoices: Invoice[];
  settings: Settings;
  verifactu: VerifactuState;
  /** This device only. */
  ui: { discreet: boolean };
}

export interface StoreStatus {
  phase: 'signedOut' | 'loading' | 'ready';
  /** Whether this device's changes have reached the server. */
  sync: 'saved' | 'saving' | 'offline';
  /** A change the server refused, for Shell to show once (clearNotice). */
  notice: string | null;
  /**
   * Deleted patients whose documents storage refused to remove for good: Shell shows them until retryFileRemovals
   * removes them, so no document outlives its patient unseen. Kept on this device with the queue.
   */
  unremovedFiles: string[];
}

/** A store failure with a message she can read; screens show its message. */
export class StoreError extends Error {
  override name = 'StoreError';
}

export interface Removed {
  patient: Patient;
  sessions: Session[];
}

const offline = 'Sin conexión: inténtalo cuando vuelva.';

const emptyData = (): AppData => ({
  version: 1,
  patients: [],
  sessions: [],
  tasks: [],
  invoices: [],
  settings: defaultSettings(),
  verifactu: initialVerifactuState,
  ui: { discreet: false },
});

let data: AppData = emptyData();
let status: StoreStatus = { phase: 'signedOut', sync: 'saved', notice: null, unremovedFiles: [] };
/** The signed-in account whose data this is; null when signed out. */
let owner: string | null = null;
let queue: Op[] = [];
/** Ops at the head of the queue being sent right now. */
let inFlight = 0;
/** Opened without a copy on this device: a fresh sign-in, so her discreet-mode default applies. */
let freshOpen = false;
let channel: RealtimeChannel | null = null;

const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getData = (): AppData => data;

/** Her data read from a copy made before tasks existed (this device's cache, a downloaded copy): one with none. */
export const withTasks = (copy: AppData): AppData => (Array.isArray(copy.tasks) ? copy : { ...copy, tasks: [] });

/** Re-renders when the selected value changes; select stable references (arrays and objects from the store). */
export function useData<T>(select: (data: AppData) => T): T {
  return useSyncExternalStore(subscribe, () => select(data));
}

export const getStatus = (): StoreStatus => status;
export const useStatus = (): StoreStatus => useSyncExternalStore(subscribe, () => status);
/** How many changes on this device still wait to reach the server. */
export const getPending = (): number => queue.length;
export const usePending = (): number => useSyncExternalStore(subscribe, getPending);
export const clearNotice = (): void => setStatus({ notice: null });

function setStatus(patch: Partial<StoreStatus>): void {
  status = { ...status, ...patch };
  notify();
}

/**
 * Deleted patients whose documents wait while Deshacer can still bring them back: a removal sent at once would leave a
 * patient Deshacer restores without their documents. releaseRemovals queues them once the offer is gone.
 */
let heldRemovals: string[] = [];
const filesOp = (patientId: string): Op => ({ kind: 'files', patientId });

const save = () => owner && cache.save(owner, { data, queue, unremovedFiles: status.unremovedFiles, heldRemovals });

/** Applies a change here at once and queues what the server needs to match it. */
function commit(next: AppData, ...ops: Op[]): void {
  data = next;
  if (owner) for (const op of ops) queue = enqueue(queue, op, inFlight);
  save();
  notify();
  if (owner && ops.length) void flush();
}

// Sending -------------------------------------------------------------------------------------------------------------

let flushing: Promise<void> | null = null;
let flushAgain = false;
let failures = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;

/** Starts sending the queue (or asks the running send to look again); resolves when that send ends. */
function flush(probe = false): Promise<void> {
  if (flushing) {
    flushAgain = true;
    return flushing;
  }
  clearTimeout(retryTimer);
  flushing = send(probe).finally(() => {
    flushing = null;
    if (flushAgain) {
      flushAgain = false;
      void flush();
    }
  });
  return flushing;
}

/** The browser knows it has no network: no request can reach the server until its online event. */
const browserOffline = (): boolean => globalThis.navigator?.onLine === false;

/** How often the panel tries the server anyway while the browser says it is offline, in case the browser is wrong. */
const offlineProbe = 30_000;

/** Sends the queue; `probe` tries even when the browser says there is no network. */
async function send(probe: boolean): Promise<void> {
  const me = owner;
  if (me && browserOffline() && !probe) {
    setStatus({ sync: 'offline' });
    // The online event sends at once; this slow try keeps a wrong offline report from holding her changes forever.
    if (queue.length) retryTimer = setTimeout(() => void flush(true), offlineProbe);
    return;
  }
  while (me && owner === me && queue.length) {
    const count = batchSize(queue);
    inFlight = count;
    if (status.sync !== 'saving') setStatus({ sync: 'saving' });
    try {
      await remote.send(me, queue.slice(0, count));
    } catch (error) {
      inFlight = 0;
      if (owner !== me) return;
      if (error instanceof RemoteError && !error.retryable && queue[0].kind === 'files') {
        // Storage refused for good: there is no server version to take, so the patient stays listed until she retries.
        const { patientId } = queue[0];
        queue = queue.slice(count);
        status = { ...status, unremovedFiles: [...status.unremovedFiles.filter((id) => id !== patientId), patientId] };
        save();
        notify();
        continue;
      }
      if (error instanceof RemoteError && !error.retryable) {
        // Refused for good (say, a patient another device just invoiced): drop it and take the server's version.
        queue = queue.slice(count);
        save();
        setStatus({ notice: 'Un cambio no se pudo guardar: se han cargado los datos del servidor.' });
        void reload();
        continue;
      }
      retryLater();
      return;
    }
    inFlight = 0;
    failures = 0;
    if (owner !== me) return;
    queue = queue.slice(count);
    save();
  }
  if (me && owner === me) setStatus({ sync: 'saved' });
}

/** The server is out of reach: say so, and try again, sooner when the browser reports the connection is back. */
function retryLater(): void {
  failures++;
  setStatus({ sync: 'offline' });
  clearTimeout(retryTimer);
  // Backs off while the outage lasts so a long one costs few requests; the online event below retries at once.
  retryTimer = setTimeout(retry, Math.min(30_000, 1000 * 2 ** failures));
}

function retry(): void {
  if (!owner) return;
  if (status.phase !== 'ready' || reloadFailed) void reload();
  void flush();
}

/** Sends everything queued; throws when the server cannot be reached. */
async function sendAll(): Promise<void> {
  await flush();
  if (flushing) await flushing;
  if (queue.length) throw new StoreError(offline);
}

// Receiving -----------------------------------------------------------------------------------------------------------

type Table = 'patients' | 'sessions' | 'tasks' | 'settings' | 'invoices';
interface Change {
  table: Table;
  payload: RealtimePostgresChangesPayload<Record<string, unknown>>;
}

let reloading: Promise<void> | null = null;
let reloadAgain = false;
let reloadFailed = false;
/** Changes that arrive while a reload is reading the server, applied on top of what it read. */
let held: Change[] | null = null;

/** Reads her whole practice from the server and puts this device's unsent changes back on top. */
export function reload(): Promise<void> {
  if (reloading) {
    reloadAgain = true;
    return reloading;
  }
  reloading = read().finally(() => {
    reloading = null;
    if (reloadAgain) {
      reloadAgain = false;
      void reload();
    }
  });
  return reloading;
}

async function read(): Promise<void> {
  const me = owner;
  if (!me) return;
  held = [];
  try {
    const snapshot = await remote.load(me);
    const stored = snapshot.settings ?? (await remote.createSettings(me, defaultSettings()));
    if (owner !== me) return;
    const settings = readSettings(stored);
    const { records } = snapshot;
    const server: AppData = {
      version: 1,
      patients: snapshot.patients,
      sessions: snapshot.sessions,
      tasks: snapshot.tasks,
      invoices: snapshot.invoices,
      settings,
      verifactu: { ...initialVerifactuState, mode: snapshot.mode ?? initialVerifactuState.mode, records, lastHash: records.at(-1)?.Huella ?? null },
      ui: freshOpen ? { discreet: settings.security?.discreetByDefault ?? false } : data.ui,
    };
    freshOpen = false;
    reloadFailed = false;
    data = applyOps(server, queue);
    const changes = held;
    held = null;
    for (const change of changes) receive(change);
    save();
    setStatus({ phase: 'ready', ...(queue.length === 0 && status.sync === 'offline' ? { sync: 'saved' } : {}) });
  } catch (error) {
    const changes = held ?? [];
    held = null;
    for (const change of changes) receive(change);
    if (owner !== me) return;
    reloadFailed = true;
    if (error instanceof RemoteError && error.retryable) retryLater();
    else {
      console.error(error);
      setStatus({ notice: 'No se pudieron cargar los datos.' });
    }
  }
}

const rowOf = (payload: Change['payload']) => (payload.eventType === 'DELETE' ? payload.old : payload.new) as Record<string, unknown>;

/** A change made on another device (or the echo of this one's), as Realtime delivers it. */
function receive(change: Change): void {
  if (held) {
    held.push(change);
    return;
  }
  const row = rowOf(change.payload);
  // Deletes reach every subscriber (Postgres cannot check a deleted row's policy); the key says whose row it was.
  if (!owner || row.owner !== owner) return;
  const { table, payload } = change;
  if (table === 'patients' || table === 'sessions' || table === 'tasks') {
    const id = String(row.id);
    // This device's own version of the row is on its way and wins.
    if (queue.some((op) => opKey(op) === `${table}:${id}`)) return;
    const op: Op =
      payload.eventType === 'DELETE'
        ? { kind: 'delete', table, id }
        : table === 'patients'
          ? { kind: 'upsert', table, row: row.data as Patient }
          : table === 'sessions'
            ? { kind: 'upsert', table, row: row.data as Session }
            : { kind: 'upsert', table, row: row.data as Task };
    data = applyOps(data, [op]);
  } else if (table === 'settings') {
    if (payload.eventType === 'DELETE') return;
    const server = { ...data, settings: readSettings(row.data as Settings), verifactu: { ...data.verifactu, mode: (row.verifactu_mode as VerifactuState['mode'] | null) ?? initialVerifactuState.mode } };
    data = applyOps(server, queue.filter((op) => op.kind === 'settings' || op.kind === 'mode'));
  } else {
    const invoice = row.data as Invoice;
    if (payload.eventType !== 'INSERT' || data.invoices.some((i) => i.number === invoice.number)) return;
    data = { ...data, invoices: [...data.invoices, invoice] };
    // Its record was written in the same transaction; read the chain on from what this device has.
    void reload();
  }
  save();
  notify();
}

/** Realtime's message that database changes now flow to this channel: about two seconds after SUBSCRIBED, measured. */
export const changesFlow = (message: { extension?: string; status?: string }): boolean => message.extension === 'postgres_changes' && message.status === 'ok';

function listen(me: string): void {
  const next = db().channel(`datos:${me}`);
  for (const table of ['patients', 'sessions', 'tasks', 'settings', 'invoices'] as const) {
    next.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => receive({ table, payload }));
  }
  // Each (re)connection misses what changed before changes flowed again: read everything once they do.
  next.on('system', {}, (message: { extension?: string; status?: string }) => {
    if (changesFlow(message) && owner === me) void reload();
  });
  next.subscribe();
  channel = next;
}

const onOnline = () => retry();
// Says so at once, not at her next change; the online event above sends what waits and says Guardado again.
const onOffline = () => setStatus({ sync: 'offline' });

// Signing in and out (auth/index.ts calls these) ---------------------------------------------------------------------

/** Opens the store for a signed-in account: this device's copy at once, then the server's, then live changes. */
export function openStore(userId: string): void {
  if (owner === userId) return;
  if (owner) void closeStore({ forget: false });
  owner = userId;
  const local = cache.load(userId);
  // Deshacer went with the page that offered it: what it held back goes now.
  queue = [...(local?.queue ?? []), ...(local?.heldRemovals ?? []).map(filesOp)];
  heldRemovals = [];
  freshOpen = !local?.data;
  data = local?.data ? { ...withTasks(local.data), settings: readSettings(local.data.settings) } : emptyData();
  status = { phase: local?.data ? 'ready' : 'loading', sync: browserOffline() ? 'offline' : queue.length ? 'saving' : 'saved', notice: null, unremovedFiles: local?.unremovedFiles ?? [] };
  notify();
  globalThis.addEventListener?.('online', onOnline);
  globalThis.addEventListener?.('offline', onOffline);
  listen(userId);
  void reload();
  if (queue.length) void flush();
}

/**
 * Closes the store. forget (signing out) drops this device's copy of her data, after one last try at sending what is
 * queued; anything still unsent stays queued for her next sign-in here.
 */
export async function closeStore({ forget }: { forget: boolean }): Promise<void> {
  const me = owner;
  if (!me) return;
  // Deshacer goes with the page: what it held back is sent with the rest.
  for (const patientId of heldRemovals) queue = enqueue(queue, filesOp(patientId), inFlight);
  heldRemovals = [];
  if (forget && queue.length) await flush();
  if (owner !== me) return;
  owner = null;
  clearTimeout(retryTimer);
  globalThis.removeEventListener?.('online', onOnline);
  globalThis.removeEventListener?.('offline', onOffline);
  if (channel) void db().removeChannel(channel);
  channel = null;
  cache.save(me, { data: forget ? null : data, queue, unremovedFiles: status.unremovedFiles, heldRemovals: [] });
  data = emptyData();
  queue = [];
  inFlight = 0;
  failures = 0;
  status = { phase: 'signedOut', sync: 'saved', notice: null, unremovedFiles: [] };
  notify();
}

function requireOwner(): string {
  if (!owner) throw new StoreError('Vuelve a entrar para continuar.');
  return owner;
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const actions = {
  savePatient(patient: Patient): void {
    commit(applyOps(data, [{ kind: 'upsert', table: 'patients', row: patient }]), { kind: 'upsert', table: 'patients', row: patient });
  },
  /** Saves a session; one moved to another day or time is due its reminder again (remindedAt goes, unless the save sets it). */
  saveSession(session: Session): void {
    const row = movedSinceReminder(data.sessions.find((s) => s.id === session.id), session);
    commit(applyOps(data, [{ kind: 'upsert', table: 'sessions', row }]), { kind: 'upsert', table: 'sessions', row });
  },
  updateSession(id: string, patch: Partial<Session>): void {
    const session = data.sessions.find((s) => s.id === id);
    if (session) actions.saveSession({ ...session, ...patch });
  },
  /**
   * Removes a patient with no issued invoices and all their sessions; returns what it removed, for Deshacer. Their
   * documents (files.ts) wait until releaseRemovals, once Deshacer is no longer offered. Archiving keeps everything.
   */
  deletePatient(id: string): Removed {
    if (data.invoices.some((invoice) => invoice.patientId === id)) throw new Error('Este paciente tiene facturas: archívalo.');
    const patient = data.patients.find((p) => p.id === id);
    if (!patient) throw new Error('Paciente no encontrado.');
    const sessions = data.sessions.filter((s) => s.patientId === id);
    const op: Op = { kind: 'delete', table: 'patients', id };
    heldRemovals = [...heldRemovals.filter((p) => p !== id), id];
    commit(applyOps(data, [op]), op);
    return { patient, sessions };
  },
  /** Puts back what deletePatient removed, their documents untouched. */
  restoreDeleted({ patient, sessions }: Removed): void {
    heldRemovals = heldRemovals.filter((id) => id !== patient.id);
    const ops: Op[] = [{ kind: 'upsert', table: 'patients', row: patient }, ...sessions.map((row): Op => ({ kind: 'upsert', table: 'sessions', row }))];
    commit(applyOps(data, ops), ...ops);
  },
  /** Sends the document removals of these patients, held while Deshacer was offered; a patient it brought back has none. */
  releaseRemovals(patientIds: string[]): void {
    const going = heldRemovals.filter((id) => patientIds.includes(id));
    heldRemovals = heldRemovals.filter((id) => !patientIds.includes(id));
    commit(data, ...going.map(filesOp));
  },
  /** Tries again to remove the documents storage refused (unremovedFiles); one it refuses again comes back to the list. */
  retryFileRemovals(): void {
    const ops = status.unremovedFiles.map((patientId): Op => ({ kind: 'files', patientId }));
    status = { ...status, unremovedFiles: [] };
    commit(data, ...ops);
  },
  deleteSession(id: string): void {
    const op: Op = { kind: 'delete', table: 'sessions', id };
    commit(applyOps(data, [op]), op);
  },
  saveTask(task: Task): void {
    const op: Op = { kind: 'upsert', table: 'tasks', row: task };
    commit(applyOps(data, [op]), op);
  },
  deleteTask(id: string): void {
    const op: Op = { kind: 'delete', table: 'tasks', id };
    commit(applyOps(data, [op]), op);
  },
  saveSettings(patch: Partial<Settings>): void {
    const op: Op = { kind: 'settings', patch: withoutIssuedLast(patch, data.invoices) };
    commit(applyOps(data, [op]), op);
  },
  setVerifactuMode(mode: VerifactuState['mode']): void {
    const op: Op = { kind: 'mode', mode };
    commit(applyOps(data, [op]), op);
  },
  setDiscreet(discreet: boolean): void {
    commit({ ...data, ui: { ...data.ui, discreet } });
  },
  /**
   * Issues invoices built by the domain (status 'ready'): records them with VeriFactu and issues them on the server in
   * one step that fails as a whole when another device issued first (then the data reloads and she reviews the month).
   * Each series the run uses moves with advanceSeries, the rule issue_invoices applies on the server.
   */
  async issueInvoices(invoices: Invoice[]): Promise<Invoice[]> {
    const me = requireOwner();
    const now = new Date();
    // Dated the day it is issued (RD 1619/2012 art. 11.1), the day its record is generated (RD 1007/2023 art. 9).
    if (invoices.some((invoice) => invoice.date !== madridDate(now))) throw new StoreError('Ha cambiado el día: vuelve a revisar las facturas.');
    // An old build would issue by old rules: only the deployed one issues, and an unreadable answer is no answer.
    const deployed = await versionBeforeIssuing();
    if (deployed === 'new') throw new StoreError(newVersionText);
    if (deployed === 'unknown') throw new StoreError(offline);
    await sendAll();
    const before = data;
    const registered = await registerInvoices(before.verifactu, invoices, before.settings, now);
    const after = advanceSeries(before.settings, registered.invoices);
    const series = [...new Set(registered.invoices.map((i) => i.series))];
    try {
      await remote.issue({
        // Where this device believes each series the run uses stands; the server refuses the run when one has moved.
        expectedLast: Object.fromEntries(series.map((s) => [s, seriesNumbering(before.settings, s).last])),
        expectedHash: before.verifactu.lastHash,
        invoices: registered.invoices,
        records: registered.state.records.slice(before.verifactu.records.length),
      });
    } catch (error) {
      if (!(error instanceof RemoteError)) throw error;
      if (error.retryable) throw new StoreError(offline);
      await reload();
      if (error.code === 'PT409') throw new StoreError('Otra sesión acaba de emitir facturas; vuelve a revisar el mes');
      if (error.code === '23505') throw new StoreError('Ese número de factura ya existe: revisa la numeración en Ajustes, Facturación.');
      throw new StoreError('No se pudieron emitir. Inténtalo de nuevo.');
    }
    if (owner !== me) return registered.invoices;
    // The series the server moved, onto whatever else changed meanwhile (Realtime may already have brought them).
    const settings = series.reduce((s, name) => withSeries(s, name, seriesNumbering(after, name)), data.settings);
    const issued = new Set(registered.invoices.map((i) => i.number));
    commit({ ...data, invoices: [...data.invoices.filter((i) => !issued.has(i.number)), ...registered.invoices], settings, verifactu: registered.state });
    return registered.invoices;
  },
  /**
   * Restores a downloaded copy (Ajustes > Datos): its patients, sessions, settings and tasks replace hers (a copy made
   * before tasks existed leaves hers as they are). Issued invoices are
   * append-only, so the copy's invoices and VeriFactu chain come in only when the account has none; otherwise hers stay,
   * with her three series, and so do the patients they name. Returns how many invoices came in and the patients it
   * dropped, whose documents wait for releaseRemovals (as deletePatient's); a patient the copy brings back keeps theirs.
   */
  async importBackup(copy: AppData): Promise<{ invoices: number; dropped: string[] }> {
    requireOwner();
    await sendAll();
    const empty = data.invoices.length === 0 && data.verifactu.records.length === 0;
    if (empty && copy.invoices.length) {
      try {
        await remote.restoreInvoices(copy.invoices, copy.verifactu.records);
      } catch (error) {
        if (!(error instanceof RemoteError)) throw error;
        if (error.retryable) throw new StoreError(offline);
        await reload();
        throw new StoreError(error.code === 'PT409' ? 'Otra sesión acaba de emitir facturas: vuelve a importar.' : 'La copia no se pudo importar.');
      }
    }
    const invoiced = new Set(data.invoices.map((i) => i.patientId));
    const incoming = new Set(copy.patients.map((p) => p.id));
    const patients = [...copy.patients, ...data.patients.filter((p) => !incoming.has(p.id) && invoiced.has(p.id))];
    const kept = new Set(patients.map((p) => p.id));
    const dropped = data.patients.filter((p) => !kept.has(p.id)).map((p) => p.id);
    const sessionIds = new Set(copy.sessions.map((s) => s.id));
    const tasks = Array.isArray(copy.tasks) ? copy.tasks : data.tasks;
    const taskIds = new Set(tasks.map((t) => t.id));
    // Her invoices stay, so every series they numbered stays hers too.
    const { numbering, rectificationNumbering, clinic } = data.settings;
    // A copy made by an older panel reads in today's shape, as the server's row does.
    const copied = readSettings(copy.settings);
    const settings: Settings = empty ? copied : { ...copied, numbering, rectificationNumbering, clinic };
    const restored = empty && copy.invoices.length ? { invoices: copy.invoices, verifactu: { ...data.verifactu, records: copy.verifactu.records, lastHash: copy.verifactu.lastHash } } : {};
    const base = { ...data, ...restored };
    const ops: Op[] = [
      ...dropped.map((id): Op => ({ kind: 'delete', table: 'patients', id })),
      // A dropped patient's sessions go with them on the server.
      ...data.sessions.filter((s) => !sessionIds.has(s.id) && !dropped.includes(s.patientId)).map((s): Op => ({ kind: 'delete', table: 'sessions', id: s.id })),
      ...patients.map((row): Op => ({ kind: 'upsert', table: 'patients', row })),
      ...copy.sessions.map((row): Op => ({ kind: 'upsert', table: 'sessions', row })),
      ...data.tasks.filter((t) => !taskIds.has(t.id)).map((t): Op => ({ kind: 'delete', table: 'tasks', id: t.id })),
      ...tasks.map((row): Op => ({ kind: 'upsert', table: 'tasks', row })),
      { kind: 'settings', patch: withoutIssuedLast(settings, base.invoices) },
    ];
    heldRemovals = [...heldRemovals.filter((id) => !kept.has(id) && !dropped.includes(id)), ...dropped];
    commit(applyOps(base, ops), ...ops);
    return { invoices: empty ? copy.invoices.length : 0, dropped };
  },
};
