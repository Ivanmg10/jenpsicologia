import { retentionOf, retentionProblem } from './clinic';
import { formatInvoiceNumber, nextSequence } from './numbering';
import { idProblem, normalizeId } from './idDocument';
import type { ForeignId, Invoice, InvoiceLine, IsoDate, Rectification, Settings } from './types';

// Facturas rectificativas. She corrects an issued invoice's recipient or lines; the panel issues a new invoice that
// replaces it (por sustitución) and the original stays issued, as the law keeps every number (RD 1619/2012 art. 15).
// The new one takes the next number of the rectificativas' own series (art. 6.1.a: "series específicas") and the
// TipoFactura of its cause (VeriFactu "Diseño de registros" v1.0, lista L2; see Rectification in types.ts).

export type RectifyCause = 'amount' | 'data';

/**
 * The one question she answers, its answers in her words, and the AEAT type and printed reason of each. Only R1 and
 * R4 apply to her: R2 and R3 (art. 80 Tres y Cuatro Ley 37/1992) recover VAT charged on taxed operations, and her
 * services are exempt (art. 20 Uno 3º). An unpaid invoice stays issued: not being paid is no correction.
 */
export const rectifyCauses: { cause: RectifyCause; label: string; type: Rectification['type']; reason: string }[] = [
  { cause: 'amount', label: 'Cambia el importe: un error, una devolución o un descuento', type: 'R1', reason: 'Modificación del importe de la operación' },
  { cause: 'data', label: 'Otro dato estaba mal (nombre, DNI, dirección, concepto)', type: 'R4', reason: 'Corrección de datos de la factura' },
];

export interface RectifyEdits {
  /** `foreignId` for a document other than a Spanish NIF, DNI or NIE (domain/idDocument.ts). */
  billTo: { name: string; taxId: string; foreignId?: ForeignId } & Partial<Record<PlaceKey, string>>;
  lines: InvoiceLine[];
  /** The IRPF rate the client withholds (her clinic invoice's, which she may correct alone); 0 for none. */
  retentionPercent: number;
}

/** The parts of an address an invoice prints (RD 1619/2012 art. 6.1.e). */
const placeKeys = ['address', 'postalCode', 'city', 'province'] as const;
type PlaceKey = (typeof placeKeys)[number];
/** The address as she typed it, trimmed, without the empty parts. */
const placeOf = (billTo: Partial<Record<PlaceKey, string>>) =>
  Object.fromEntries(placeKeys.flatMap((key) => (billTo[key]?.trim() ? [[key, billTo[key]!.trim()]] : []))) as Partial<Record<PlaceKey, string>>;

/** The invoice that replaced `invoice`, if one did. */
export const correctionOf = (invoices: Invoice[], invoice: Pick<Invoice, 'number'>): Invoice | undefined =>
  invoices.find((i) => i.corrects === invoice.number);

/** The invoices that stand: each corrected one gives way to the one that replaced it, so totals count each sale once. */
export const standingInvoices = (invoices: Invoice[]): Invoice[] => {
  const corrected = new Set(invoices.flatMap((i) => (i.corrects ? [i.corrects] : [])));
  return invoices.filter((i) => !corrected.has(i.number));
};

/** How one invoice adds to a period's totals (periodLedger). */
export interface LedgerRow {
  invoice: Invoice;
  /**
   * 1: it counts. 0: listed, not counted, as a rectificativa issued in the same period replaced it. -1: issued in an
   * earlier period, which counted it, and replaced in this one, which takes it back.
   */
  sign: 1 | 0 | -1;
  /** The rectificativa that replaced it, for 0 and -1. */
  replacedBy?: Invoice;
}

/**
 * The invoices issued in a period (a quarter or a month), as its totals count them: an invoice replaced by a rectificativa
 * in the same period is listed and not added, and the rectificativa is; when the invoice it replaces was issued in an
 * earlier period, that period keeps it as declared (her modelo 130 is filed) and this one takes it back. So any split of
 * time adds up to what stands, each sale once. `all` holds the invoices a rectificativa may replace.
 */
export function periodLedger(period: Invoice[], all: Invoice[]): LedgerRow[] {
  const issued = new Set(period.map((i) => i.number));
  return period.flatMap((invoice): LedgerRow[] => {
    const replacedBy = correctionOf(period, invoice);
    const row: LedgerRow = replacedBy ? { invoice, sign: 0, replacedBy } : { invoice, sign: 1 };
    const earlier = invoice.corrects && !issued.has(invoice.corrects) ? all.find((i) => i.number === invoice.corrects) : undefined;
    return earlier ? [row, { invoice: earlier, sign: -1, replacedBy: invoice }] : [row];
  });
}

/** A period's total of one amount (periodLedger). */
export const ledgerTotal = (rows: LedgerRow[], amount: (invoice: Invoice) => number): number => rows.reduce((total, row) => total + row.sign * amount(row.invoice), 0);

const sum = (lines: InvoiceLine[]) => lines.reduce((total, line) => total + line.amountCents, 0);

/** The number and place in its series the next rectificativa dated `today` takes. */
function nextRectification(settings: Settings, today: IsoDate): Pick<Invoice, 'series' | 'year' | 'sequence' | 'number'> {
  const numbering = settings.rectificationNumbering;
  const year = Number(today.slice(0, 4));
  const sequence = nextSequence(numbering, year);
  return { series: 'rectification', year, sequence, number: formatInvoiceNumber(numbering, sequence, year) };
}

/** What stops the correction from being issued, in her words; empty when it can go. */
export function rectifyProblems(original: Invoice, edits: RectifyEdits, invoices: Invoice[], settings: Settings, today: IsoDate): string[] {
  const problems: string[] = [];
  const replaced = correctionOf(invoices, original);
  if (replaced) problems.push(`Ya la rectifica la ${replaced.number}`);
  const { number } = nextRectification(settings, today);
  if (invoices.some((i) => i.number === number)) problems.push(`La ${number} ya existe: cambia la serie de rectificativas en Ajustes, Facturación`);
  if (!edits.billTo.name.trim()) problems.push('Escribe el nombre');
  if (!edits.billTo.taxId.trim()) problems.push('Escribe el DNI o NIF');
  else if (edits.billTo.foreignId) {
    const id = idProblem(edits.billTo.taxId, edits.billTo.foreignId);
    if (id) problems.push(id);
  }
  if (!edits.billTo.address?.trim()) problems.push('Escribe la dirección');
  if (edits.lines.length === 0) problems.push('Deja al menos una línea');
  if (edits.lines.some((l) => !l.description.trim())) problems.push('Cada línea necesita un concepto');
  if (edits.lines.some((l) => !Number.isInteger(l.quantity) || l.quantity < 1 || !Number.isInteger(l.unitCents) || l.unitCents < 0)) {
    problems.push('Revisa cantidades e importes');
  }
  const rate = retentionProblem(edits.retentionPercent);
  if (rate) problems.push(rate);
  const same =
    edits.billTo.name.trim() === original.billTo.name &&
    edits.billTo.taxId.trim() === original.billTo.taxId &&
    JSON.stringify(edits.billTo.foreignId ?? null) === JSON.stringify(original.billTo.foreignId ?? null) &&
    JSON.stringify(placeOf(edits.billTo)) === JSON.stringify(placeOf(original.billTo)) &&
    JSON.stringify(edits.lines.map(lineKey)) === JSON.stringify(original.lines.map(lineKey)) &&
    edits.retentionPercent === (original.retention?.percent ?? 0);
  if (same) problems.push('No has cambiado nada');
  return problems;
}

const lineKey = (l: InvoiceLine) => [l.description, l.quantity, l.unitCents];

/**
 * The corrective invoice, numbered after the last rectificativa and dated `today`. It keeps the original's month and patient
 * (it bills the same sessions), withholds at the rate she gives, and carries her details and legal text as they are now.
 * Throws when rectifyProblems has any.
 */
export function buildRectification(original: Invoice, edits: RectifyEdits, cause: RectifyCause, invoices: Invoice[], settings: Settings, today: IsoDate): Invoice {
  const problems = rectifyProblems(original, edits, invoices, settings, today);
  if (problems.length) throw new Error(problems.join('. '));
  const { type, reason } = rectifyCauses.find((c) => c.cause === cause)!;
  const lines = edits.lines.map((l) => ({ ...l, description: l.description.trim(), amountCents: l.quantity * l.unitCents }));
  const totalCents = sum(lines);
  const retention = retentionOf(totalCents, edits.retentionPercent);
  const { foreignId } = edits.billTo;
  return {
    kind: original.kind,
    patientId: original.patientId,
    month: original.month,
    date: today,
    billTo: {
      name: edits.billTo.name.trim(),
      taxId: foreignId ? normalizeId(edits.billTo.taxId, foreignId) : edits.billTo.taxId.trim().toUpperCase(),
      ...(foreignId && { foreignId }),
      ...placeOf(edits.billTo),
      ...(original.billTo.phone && { phone: original.billTo.phone }),
    },
    lines,
    totalCents,
    ...(retention && { retention }),
    ...nextRectification(settings, today),
    issuer: settings.fiscal,
    legalText: settings.legalText,
    corrects: original.number,
    // Her services are exempt, so the corrected invoice's tax is 0.
    rectification: { type, reason, corrected: { number: original.number, date: original.date, baseCents: original.totalCents, taxCents: 0 } },
  };
}
