import { retentionOf, unitCents } from './clinic';
import { idProblem } from './idDocument';
import { formatInvoiceNumber, nextSequence } from './numbering';
import { inMonth, isReport, toInvoice } from './sessions';
import { conceptOf, templateOf } from './template';
import type { BillTo, Clinic, Invoice, InvoiceDraft, InvoiceLine, IsoDate, Month, Numbering, Patient, Problem, Session, Settings, Tutor } from './types';

/** A run of invoices. They get numbers only when nothing blocks them, so a blocked run issues nothing. */
export type InvoiceRun =
  | { status: 'ready'; invoices: Invoice[]; warnings: Problem[] }
  | { status: 'blocked'; drafts: InvoiceDraft[]; blocking: Problem[]; warnings: Problem[] };

export function lastDayOfMonth(month: Month): IsoDate {
  const [year, monthNumber] = month.split('-').map(Number);
  return `${month}-${String(new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()).padStart(2, '0')}`;
}

/** The payer's details as the invoice keeps them ("A la atención de"): only what they have. */
function billToOf(payer: Patient | Tutor | Clinic, taxId: string | null): BillTo {
  const { name, address, postalCode, city, province } = payer;
  const phone = 'phone' in payer ? payer.phone : undefined;
  const foreignId = 'foreignId' in payer ? payer.foreignId : undefined;
  const optional = Object.entries({ address, postalCode, city, province, phone }).filter(([, value]) => value?.trim());
  return { name, taxId, ...(foreignId && { foreignId }), ...Object.fromEntries(optional.map(([key, value]) => [key, value!.trim()])) };
}

/**
 * One invoice per patient with billable sessions or informes in `month`, a line per session worded by her template (with
 * its date), then a line per informe (her informe concept, at its price), billed to the tutor for a minor, dated `issued`
 * (the day she issues them) and numbered consecutively in patient-number order.
 */
export function buildMonthInvoices(patients: Patient[], sessions: Session[], month: Month, settings: Settings, issued: IsoDate): InvoiceRun {
  const billed = new Map<string, Session[]>();
  for (const session of sessions) {
    if (inMonth(session.date, month) && toInvoice(session, settings.billedOutsideUntil)) {
      billed.set(session.patientId, [...(billed.get(session.patientId) ?? []), session]);
    }
  }
  const known = new Map(patients.map((patient) => [patient.id, patient]));
  const blocking: Problem[] = [];
  const warnings: Problem[] = [];
  const template = templateOf(settings);

  for (const patientId of [...billed.keys()].sort(compare)) {
    if (!known.has(patientId)) {
      blocking.push({ kind: 'unknownPatient', patientId, sessionIds: ids(billed.get(patientId) ?? []) });
    }
  }

  const drafts = [...known.values()]
    .sort((a, b) => a.number - b.number || compare(a.id, b.id))
    .flatMap((patient): InvoiceDraft[] => {
      const list = billed.get(patient.id)?.sort((a, b) => Number(isReport(a)) - Number(isReport(b)) || chronological(a, b));
      if (!list) return [];
      const payer = patient.tutor ?? patient;
      const taxId = payer.dni?.trim() || null;
      if (!taxId) blocking.push({ kind: 'missingTaxId', patientId: patient.id, billTo: payer.name });
      else if (idProblem(taxId, payer.foreignId)) warnings.push({ kind: 'invalidTaxId', patientId: patient.id, taxId });
      if (!payer.address?.trim()) blocking.push({ kind: 'missingAddress', patientId: patient.id, billTo: payer.name });
      const unpaid = list.filter((session) => session.payment === null);
      if (unpaid.length) warnings.push({ kind: 'unpaid', patientId: patient.id, sessionIds: ids(unpaid) });
      const notHeld = list.filter((session) => session.status === 'upcoming');
      if (notHeld.length) warnings.push({ kind: 'notHeld', patientId: patient.id, sessionIds: ids(notHeld) });

      const lines = list.map(
        (session): InvoiceLine => ({
          description: conceptOf(template, session),
          date: session.date,
          sessionId: session.id,
          quantity: 1,
          unitCents: session.priceCents,
          amountCents: session.priceCents,
        }),
      );
      return [{ kind: 'patient', patientId: patient.id, month, date: issued, billTo: billToOf(payer, taxId), lines, totalCents: sum(lines) }];
    });

  if (blocking.length) return { status: 'blocked', drafts, blocking, warnings };
  return { status: 'ready', invoices: issue(drafts, 'general', settings.numbering, settings), warnings };
}

/**
 * The clinic's invoice for `month`: a line per line type she billed (`quantities` by ClinicLine.id; nothing for a line
 * switched off or at 0), in her order, at its unit amount; the clinic withholds its retention from what it pays. Dated
 * `issued`, in its own series or the shared one.
 */
export function buildClinicInvoice(clinic: Clinic, quantities: Readonly<Record<string, number>>, month: Month, settings: Settings, issued: IsoDate): InvoiceRun {
  const billed = clinic.enabled ? clinic.lines.filter((line) => line.enabled && Number.isInteger(quantities[line.id]) && quantities[line.id] > 0) : [];
  if (billed.length === 0) return { status: 'ready', invoices: [], warnings: [] };
  const blocking: Problem[] = [];
  const lines = billed.flatMap((line): InvoiceLine[] => {
    const unit = unitCents(line.price);
    if (unit === null) {
      blocking.push({ kind: 'missingPrice', patientId: null, line: line.label });
      return [];
    }
    const quantity = quantities[line.id];
    return [{ description: line.label, clinicLine: line.id, quantity, unitCents: unit, amountCents: quantity * unit }];
  });
  const taxId = clinic.taxId?.trim() || null;
  const totalCents = sum(lines);
  const retention = retentionOf(totalCents, clinic.retentionPercent);
  const draft: InvoiceDraft = {
    kind: 'clinic',
    patientId: null,
    month,
    date: issued,
    billTo: billToOf(clinic, taxId),
    lines,
    totalCents,
    ...(retention && { retention }),
  };
  // A clinic saved by the first Ajustes form may have no name: the invoice prints whom it goes to (RD 1619/2012 art. 6.1.d).
  if (!clinic.name.trim()) blocking.push({ kind: 'missingName', patientId: null });
  if (!taxId) blocking.push({ kind: 'missingTaxId', patientId: null, billTo: clinic.name });
  if (!draft.billTo.address) blocking.push({ kind: 'missingAddress', patientId: null, billTo: clinic.name });
  if (blocking.length) return { status: 'blocked', drafts: [draft], blocking, warnings: [] };
  const own = clinic.numbering;
  return { status: 'ready', invoices: issue([draft], own ? 'clinic' : 'general', own ?? settings.numbering, settings), warnings: [] };
}

function issue(drafts: InvoiceDraft[], series: Invoice['series'], numbering: Numbering, settings: Settings): Invoice[] {
  if (drafts.length === 0) return [];
  const year = Number(drafts[0].date.slice(0, 4));
  const first = nextSequence(numbering, year);
  return drafts.map((draft, index) => {
    const { name, taxId, address } = draft.billTo;
    // The callers block first; this keeps an invoice without the payer's name, tax id or address impossible to construct.
    if (!name.trim() || !taxId || !address) throw new Error(`Cannot issue an invoice to "${name}" without a name, a tax id and an address`);
    const sequence = first + index;
    return {
      ...draft,
      billTo: { ...draft.billTo, taxId },
      series,
      year,
      sequence,
      number: formatInvoiceNumber(numbering, sequence, year),
      issuer: settings.fiscal,
      legalText: settings.legalText,
      template: templateOf(settings),
    };
  });
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const chronological = (a: Session, b: Session): number => compare(a.date, b.date) || compare(a.time, b.time) || compare(a.id, b.id);
const ids = (sessions: Session[]): string[] => [...sessions].sort(chronological).map((session) => session.id);
const sum = (lines: InvoiceLine[]): number => lines.reduce((total, line) => total + line.amountCents, 0);
