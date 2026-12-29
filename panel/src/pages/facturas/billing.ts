import { buildClinicInvoice, buildMonthInvoices, lastDayOfMonth, type InvoiceRun } from '../../domain/invoices';
import { advanceNumbering } from '../../domain/numbering';
import { correctionOf, standingInvoices } from '../../domain/rectify';
import { inMonth, toInvoice } from '../../domain/sessions';
import type { Invoice, InvoiceDraft, InvoiceLine, IsoDate, Month, Patient, Problem, Session, Settings } from '../../domain/types';
import type { VerifactuProblem } from '../../domain/verifactu';
import { dateShort } from '../../format';
import { addDays, addMonths } from '../sesiones/schedule';

// What the invoice screens derive from the store: which months still need invoices and what closing one would issue.

export interface Practice {
  patients: Patient[];
  sessions: Session[];
  invoices: Invoice[];
  settings: Settings;
}

/** Sessions and informes some invoice lines bill (a clinic line's quantity counts as sessions), for countText. */
export function lineCounts(lines: Pick<InvoiceLine, 'sessionId' | 'quantity'>[], sessions: ReadonlyMap<string, Pick<Session, 'kind'>>): { count: number; reports: number } {
  const sum = (list: Pick<InvoiceLine, 'quantity'>[]) => list.reduce((n, line) => n + line.quantity, 0);
  const reports = sum(lines.filter((line) => line.sessionId !== undefined && sessions.get(line.sessionId)?.kind === 'report'));
  return { count: sum(lines) - reports, reports };
}

/**
 * "11 facturas · 1 rectificada, no suma": every invoice a list shows, then those of them a rectificativa in `all`
 * replaced, which the list's totals leave out (each sale counts once).
 */
export function invoiceCountText(list: Invoice[], all: Invoice[]): string {
  const shown = list.length === 1 ? '1 factura' : `${list.length} facturas`;
  const replaced = list.filter((invoice) => correctionOf(all, invoice)).length;
  if (replaced === 0) return shown;
  return `${shown} · ${replaced === 1 ? '1 rectificada, no suma' : `${replaced} rectificadas, no suman`}`;
}

/** Ids of the sessions that issued invoices already cover. */
export const invoicedIds = (invoices: Invoice[]): Set<string> =>
  new Set(invoices.flatMap((invoice) => invoice.lines.flatMap((line) => (line.sessionId ? [line.sessionId] : []))));

export interface MonthState {
  month: Month;
  /** Issued, in the order they were issued. */
  invoices: Invoice[];
  /** Billable sessions no invoice covers yet. */
  pending: Session[];
}

/**
 * Every month with issued invoices or billable sessions still to invoice, newest first; sessions billed in her previous
 * system (`billedOutsideUntil`, or marked by the import) are not to invoice.
 */
export function invoiceMonths(sessions: Session[], invoices: Invoice[], billedOutsideUntil: Month | null | undefined): MonthState[] {
  const covered = invoicedIds(invoices);
  const months = new Map<Month, MonthState>();
  const of = (month: Month): MonthState => {
    let state = months.get(month);
    if (!state) months.set(month, (state = { month, invoices: [], pending: [] }));
    return state;
  };
  for (const invoice of invoices) of(invoice.month).invoices.push(invoice);
  for (const session of sessions) if (toInvoice(session, billedOutsideUntil) && !covered.has(session.id)) of(session.date.slice(0, 7)).pending.push(session);
  return [...months.values()].sort((a, b) => (a.month < b.month ? 1 : -1));
}

const seriesOrder: Invoice['series'][] = ['general', 'clinic', 'rectification'];

/** The numbers of a month's invoices, one range per series: "2026-069 a 2026-078 · R2026-001", never one mixing two. */
export function numberRanges(invoices: Pick<Invoice, 'series' | 'number' | 'year' | 'sequence'>[]): string {
  return seriesOrder
    .map((series) => invoices.filter((i) => i.series === series).sort((a, b) => a.year - b.year || a.sequence - b.sequence))
    .filter((list) => list.length > 0)
    .map((list) => (list.length > 1 ? `${list[0].number} a ${list.at(-1)!.number}` : list[0].number))
    .join(' · ');
}

/** The oldest month with sessions still to invoice. */
export const oldestPendingMonth = (months: MonthState[]): Month | null => months.filter((m) => m.pending.length > 0).at(-1)?.month ?? null;

/** Invoices a month's pending sessions become: one per patient. */
export const pendingInvoiceCount = (state: MonthState): number => new Set(state.pending.map((s) => s.patientId)).size;

export interface Quarter {
  year: number;
  /** 1 to 4. */
  quarter: number;
  months: Month[];
}

export function quarterOf(month: Month): Quarter {
  const year = Number(month.slice(0, 4));
  const quarter = Math.ceil(Number(month.slice(5, 7)) / 3);
  const months = [1, 2, 3].map((i) => `${year}-${String((quarter - 1) * 3 + i).padStart(2, '0')}`);
  return { year, quarter, months };
}

/**
 * Why `until` cannot be the last month she invoiced outside the panel, or null: a month the panel already invoiced
 * stays the panel's, and a month not begun has nothing billed yet.
 */
export function billedOutsideProblem(until: Month, invoices: Pick<Invoice, 'series' | 'month'>[], today: IsoDate): string | null {
  if (until > today.slice(0, 7)) return 'Ese mes aún no ha empezado';
  const first = invoices.filter((i) => i.series !== 'rectification').map((i) => i.month).sort()[0];
  return first && until >= first ? `El panel ya facturó ${monthName(first)} de ${first.slice(0, 4)}: elige un mes anterior` : null;
}

/** "noviembre". */
export const monthName = (month: Month): string => new Date(`${month}-01T12:00:00`).toLocaleDateString('es-ES', { month: 'long' });
/** "Noviembre". */
export const monthTitle = (month: Month): string => monthName(month).replace(/^./, (c) => c.toUpperCase());

/** The clinic's invoice at month close: whether it goes out with this close, and her quantity of each line (by ClinicLine.id). */
export interface ClinicChoice {
  include: boolean;
  quantities: Readonly<Record<string, number>>;
}

/**
 * The last day the clinic's invoice for `month` is on time: invoices to a business for a month go out before the 16th
 * of the next one (RD 1619/2012 art. 13.2).
 */
export function clinicDueBy(month: Month): IsoDate {
  const [year, number] = month.split('-').map(Number);
  return number === 12 ? `${year + 1}-01-15` : `${year}-${String(number + 1).padStart(2, '0')}-15`;
}

export interface ClinicDue {
  month: Month;
  /** Its last day on time (clinicDueBy). */
  dueBy: IsoDate;
  late: boolean;
}

/**
 * The clinic invoice still to issue, oldest first: last month's, and this month's from its last day, or from the day she
 * invoices her patients early (it may go out with theirs, or wait). None once issued, skipped (Settings.clinicSkipped),
 * for a month she billed outside the panel, or without a clinic; an older month stops asking (its close stays open in Facturas).
 */
export function clinicPending(
  settings: Partial<Pick<Settings, 'clinic' | 'clinicSkipped' | 'billedOutsideUntil'>>,
  invoices: Pick<Invoice, 'kind' | 'month'>[],
  today: IsoDate,
): ClinicDue | null {
  if (!settings.clinic?.enabled) return null;
  const thisMonth = today.slice(0, 7);
  const closed = today === lastDayOfMonth(thisMonth) || invoices.some((i) => i.kind === 'patient' && i.month === thisMonth);
  const months = [addMonths(thisMonth, -1), ...(closed ? [thisMonth] : [])];
  const owed = (month: Month) =>
    !(settings.billedOutsideUntil && month <= settings.billedOutsideUntil) &&
    !settings.clinicSkipped?.includes(month) &&
    !invoices.some((i) => i.kind === 'clinic' && i.month === month);
  const month = months.find(owed);
  return month ? { month, dueBy: clinicDueBy(month), late: today > clinicDueBy(month) } : null;
}

/** Quantities a month's clinic invoice starts from: those of the latest clinic invoice before it (as corrected), by line. */
export function lastClinicQuantities(invoices: Invoice[], month: Month): Record<string, number> {
  const latest = standingInvoices(invoices)
    .filter((i) => i.kind === 'clinic' && i.month < month)
    .reduce<Invoice | null>((found, i) => (!found || i.month >= found.month ? i : found), null);
  return Object.fromEntries((latest?.lines ?? []).flatMap((l) => (l.clinicLine ? [[l.clinicLine, l.quantity]] : [])));
}

/**
 * The first day `month` can be closed, as its sessions stand on `today`. A monthly invoice goes out by the month's last
 * day and bills operations already done (RD 1619/2012 art. 11 and 13.2), so the month may close early once every session
 * in it has happened: one still to come opens it the day after (or the day she marks it held), and one dated later than
 * today waits for its day. Never before the month starts, never after its last day.
 */
export function closeOpensOn(sessions: Pick<Session, 'date' | 'status'>[], month: Month, today: IsoDate): IsoDate {
  const last = lastDayOfMonth(month);
  const done = sessions.filter((s) => inMonth(s.date, month)).map((s) => (s.status === 'upcoming' && s.date >= today ? addDays(s.date, 1) : s.date));
  const opens = done.reduce((latest, date) => (date > latest ? date : latest), `${month}-01`);
  return opens < last ? opens : last;
}

/** Closing `month` on `today` is early: before its last day, when its invoices bill only the sessions held so far. */
export const closesEarly = (month: Month, today: IsoDate): boolean => today < lastDayOfMonth(month);

const dayMonth = (date: IsoDate) => dateShort(date).slice(0, 5);

/** What she confirms before closing a month early, in plain words, for the invoices that go out; '' when none does. */
export const earlyCloseText = (month: Month, issues: { patients: boolean; clinic: boolean }): string =>
  [
    issues.patients &&
      `Cierras ${monthName(month)} antes del ${dayMonth(lastDayOfMonth(month))}: estas facturas cobran solo las sesiones hechas hasta hoy. ` +
        `Si después añades otra sesión de ${monthName(month)}, irá en una segunda factura a final de mes.`,
    // One clinic invoice a month: a session there after it would need a rectificativa.
    issues.clinic && `La factura de la clínica de ${monthName(month)} sale una sola vez: si aún te quedan sesiones allí este mes, elige «Más tarde».`,
  ]
    .filter(Boolean)
    .join(' ');

/** Why Emitir waits on an early close she has not confirmed, or null. */
export const earlyCloseBlock = (month: Month, today: IsoDate, confirmed: boolean): string | null =>
  closesEarly(month, today) && !confirmed ? 'Confirma que cierras el mes antes de tiempo' : null;

/**
 * When a month closes, for the lists: "el 30/11", and ", o antes si lo confirmas" while it is under way and may close
 * early (closeOpensOn before its last day).
 */
export const closeWhenText = (opensOn: IsoDate, month: Month, today: IsoDate): string => {
  const last = lastDayOfMonth(month);
  const early = today >= `${month}-01` && closesEarly(month, today) && opensOn < last;
  return early ? `el ${dayMonth(last)}, o antes si lo confirmas` : `el ${dayMonth(last)}`;
};

export interface Close {
  /**
   * The first day the month can be closed (closeOpensOn): its last day at the latest, earlier once every session in it
   * has happened. Before it `invoices` is null.
   */
  opensOn: IsoDate;
  /** She invoiced this month outside the panel (Settings.billedOutsideUntil): nothing is issued for it. */
  billedOutside: boolean;
  patients: InvoiceRun;
  /** Null when no clinic invoice goes out with this close. */
  clinic: InvoiceRun | null;
  /** Everything to issue, numbered in order, once nothing blocks. */
  invoices: Invoice[] | null;
  blocking: Problem[];
  warnings: Problem[];
  /** The numbering cannot place this month (a later year is already numbered). */
  numberingError: string | null;
}

/**
 * What closing `month` on `today` (her date, Madrid) issues: an invoice per patient for the sessions no invoice covers
 * yet (so a late session gets its own invoice instead of a second copy of the month), then the clinic's, which continues
 * a shared series. Every one is dated `today`, the day it is issued. Before the month's last day the clinic's goes out
 * only if she says so (Cerrar el mes offers "Más tarde" first): the panel does not hold the sessions the clinic settles.
 */
export function prepareClose(practice: Practice, month: Month, clinic: ClinicChoice | null, today: IsoDate): Close {
  const { patients, sessions, invoices, settings } = practice;
  const covered = invoicedIds(invoices);
  const opensOn = closeOpensOn(sessions, month, today);
  const none: InvoiceRun = { status: 'ready', invoices: [], warnings: [] };
  const idle = { opensOn, patients: none, clinic: null, invoices: null, blocking: [], warnings: [] };
  if (settings.billedOutsideUntil && month <= settings.billedOutsideUntil) return { ...idle, billedOutside: true, numberingError: null };
  try {
    const patientRun = buildMonthInvoices(patients, sessions.filter((s) => !covered.has(s.id)), month, settings, today);
    const issuedFirst = patientRun.status === 'ready' ? patientRun.invoices : [];
    const clinicRun =
      clinic?.include && settings.clinic && today >= opensOn
        ? buildClinicInvoice(settings.clinic, clinic.quantities, month, { ...settings, numbering: advanceNumbering(settings.numbering, issuedFirst) }, today)
        : null;
    const runs = clinicRun ? [patientRun, clinicRun] : [patientRun];
    const blocking = runs.flatMap((run) => (run.status === 'blocked' ? run.blocking : []));
    const ready = runs.every((run) => run.status === 'ready') && today >= opensOn;
    return {
      opensOn,
      billedOutside: false,
      patients: patientRun,
      clinic: clinicRun,
      invoices: ready ? runs.flatMap((run) => (run.status === 'ready' ? run.invoices : [])) : null,
      blocking,
      warnings: runs.flatMap((run) => run.warnings),
      numberingError: null,
    };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return { ...idle, billedOutside: false, numberingError: error.message };
  }
}

/** Why the tax office would refuse these invoices' records today, in one short line beside Emitir; null when none. */
export function emitBlock(problems: VerifactuProblem[]): string | null {
  const [first] = problems;
  if (!first) return null;
  switch (first.kind) {
    case 'futureDate':
      return `Se puede emitir a partir del ${dateShort(first.date).slice(0, 5)}`;
    case 'numberCharacters':
      return `El número ${first.number} lleva caracteres que Hacienda no admite`;
    case 'issuerNif':
      return 'Revisa tu NIF en Ajustes';
    case 'producer':
      return 'Faltan los datos del productor en Ajustes, VeriFactu';
  }
}

/** One patient's line in the review: their draft, what blocks it and what to look at. */
export interface ReviewRow {
  patient: Patient;
  /** Null when the month only has no-shows for them. */
  draft: InvoiceDraft | null;
  /** The sessions and informes its draft bills. */
  counts: { count: number; reports: number };
  missingTaxId: boolean;
  /** The person billed (the tutor for a minor) has no address. */
  missingAddress: boolean;
  invalidTaxId: boolean;
  /** Held (or billed) and not paid; sessions still to come count only as notHeld. */
  unpaid: Session[];
  notHeld: Session[];
  /** No-shows not invoiced yet, billed or not. */
  noShows: Session[];
}

export function reviewRows(practice: Practice, month: Month, close: Close): ReviewRow[] {
  const { patients, sessions, invoices } = practice;
  const covered = invoicedIds(invoices);
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const drafts: InvoiceDraft[] = close.patients.status === 'ready' ? close.patients.invoices : close.patients.drafts;
  const problems = [...close.blocking, ...close.warnings];
  const sessionsOf = (patientId: string, kind: 'unpaid' | 'notHeld') =>
    problems.flatMap((p) => (p.kind === kind && p.patientId === patientId ? p.sessionIds.flatMap((id) => byId.get(id) ?? []) : []));
  return patients
    .map((patient): ReviewRow => {
      const draft = drafts.find((d) => d.patientId === patient.id) ?? null;
      return {
        patient,
        draft,
        counts: lineCounts(draft?.lines ?? [], byId),
        missingTaxId: problems.some((p) => p.kind === 'missingTaxId' && p.patientId === patient.id),
        missingAddress: problems.some((p) => p.kind === 'missingAddress' && p.patientId === patient.id),
        invalidTaxId: problems.some((p) => p.kind === 'invalidTaxId' && p.patientId === patient.id),
        unpaid: sessionsOf(patient.id, 'unpaid').filter((s) => s.status !== 'upcoming'),
        notHeld: sessionsOf(patient.id, 'notHeld'),
        noShows: sessions.filter((s) => s.patientId === patient.id && s.status === 'noShow' && inMonth(s.date, month) && !covered.has(s.id)),
      };
    })
    .filter((row) => row.draft || row.noShows.length)
    .sort((a, b) => a.patient.number - b.patient.number);
}
