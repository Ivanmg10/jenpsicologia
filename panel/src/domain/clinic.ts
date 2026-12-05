import type { Clinic, ClinicLine, ClinicPrice, InvoiceDraft, Retention } from './types';

// Her monthly invoice to the clinic (Ajustes > Clínica, Facturas > Cerrar el mes): her own lines at her prices, and the
// IRPF the clinic withholds. Money stays in integer cents; a percentage carries at most two decimals.

/**
 * `percent` % of `cents`, to the cent, halves away from zero: Postgres round(), which the invoices table's check
 * (supabase/migrations/20261128130000_invoice_amounts.sql) applies to the same numbers.
 */
export function percentOf(cents: number, percent: number): number {
  // Integers throughout: hundredths of a percent, then ten-thousandths of a cent.
  const rounded = Math.floor((Math.abs(cents) * Math.round(percent * 100) + 5000) / 10_000);
  return cents < 0 ? -rounded + 0 : rounded;
}

/** At most two decimals, the precision percentOf and the invoices check agree on. */
const twoDecimals = (value: number) => Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-9;

/** One unit of a line, in cents; null while part of its price is still empty. */
export function unitCents(price: ClinicPrice): number | null {
  if (price.kind === 'fixed') return price.cents;
  return price.percent === null || price.ofCents === null ? null : percentOf(price.ofCents, price.percent);
}

/**
 * The lines of her clinic template: her 36 € share of a 60 € basic session, 20 € for a specialised one, 70% of 60 € for
 * other services, and the psychological report, which has no price there: she sets it.
 */
export const herClinicLines = (): ClinicLine[] => [
  { id: 'basica', label: 'Servicios Sanitarios, Atención Psicológica Básica', enabled: true, price: { kind: 'fixed', cents: 3600 } },
  { id: 'especializada', label: 'Servicios Sanitarios, Atención Psicológica Especializada', enabled: true, price: { kind: 'fixed', cents: 2000 } },
  { id: 'otros', label: 'Otros servicios', enabled: true, price: { kind: 'percent', percent: 70, ofCents: 6000 } },
  { id: 'informe', label: 'Informe psicológico', enabled: true, price: { kind: 'fixed', cents: null } },
];

/** IRPF withheld on professional fees (Ley 35/2006 art. 101.5.a; RIRPF art. 95.1). */
export const professionalRetention = 15;

/** A clinic as she first switches it on: her template's lines and the usual retention; whom it goes to is hers to fill. */
export const newClinic = (): Clinic => ({ enabled: true, name: '', taxId: null, address: '', lines: herClinicLines(), retentionPercent: professionalRetention, numbering: null });

/**
 * The clinic as stored (her settings row or this device's copy, both JSON) in today's shape. One saved before lines and a
 * retention existed (a single price per session) takes her template's lines and 15%; what she typed stays.
 */
export function readClinic(stored: unknown): Clinic | null {
  if (!stored || typeof stored !== 'object') return null;
  const { sessionPriceCents: _, ...clinic } = stored as Partial<Clinic> & { sessionPriceCents?: number };
  return { ...clinic, lines: clinic.lines ?? herClinicLines(), retentionPercent: clinic.retentionPercent ?? professionalRetention } as Clinic;
}

/** What stops her clinic settings from saving, in her words. */
export interface ClinicProblems {
  /** The invoice prints whom it goes to: their name, NIF and address (RD 1619/2012 art. 6.1.d and e). */
  recipient: Partial<Record<'name' | 'taxId' | 'address', string>>;
  /** By line id. */
  lines: Record<string, string>;
  list: string | null;
  retention: string | null;
}

/** An empty part is no problem (she prices the line before she bills it); what she typed must be an amount or a rate. */
function priceProblem(price: ClinicPrice): string | null {
  if (price.kind === 'fixed') return Number.isNaN(price.cents) ? 'Escribe un importe' : null;
  if (price.percent !== null && !(twoDecimals(price.percent) && price.percent >= 0 && price.percent <= 100)) return 'Porcentaje de 0 a 100, con dos decimales como mucho';
  return Number.isNaN(price.ofCents) ? 'Escribe un importe' : null;
}

/** Why a retention rate cannot be used, or null: 0 to 99,99, two decimals at most (the invoices table's check). */
export const retentionProblem = (rate: number): string | null => (twoDecimals(rate) && rate >= 0 && rate < 100 ? null : 'Retención de 0 a 99,99 %');

export function clinicProblems(clinic: Clinic): ClinicProblems {
  const recipient: ClinicProblems['recipient'] = {};
  if (!clinic.name.trim()) recipient.name = 'Escribe el nombre';
  if (!clinic.taxId?.trim()) recipient.taxId = 'Escribe el NIF o DNI';
  if (!clinic.address?.trim()) recipient.address = 'Escribe la dirección: la factura la lleva';
  const seen = new Set<string>();
  const lines: Record<string, string> = {};
  for (const line of clinic.lines) {
    // Two lines with one concept would read as one on the invoice.
    const key = line.label.trim().toLowerCase();
    const problem = !key ? 'Escribe el concepto' : seen.has(key) ? 'Ya hay una línea con este concepto' : priceProblem(line.price);
    seen.add(key);
    if (problem) lines[line.id] = problem;
  }
  return {
    recipient,
    lines,
    list: clinic.lines.length ? null : 'Añade al menos una línea',
    retention: retentionProblem(clinic.retentionPercent),
  };
}

export const clinicBlocked = (problems: ClinicProblems): boolean =>
  Object.keys(problems.recipient).length > 0 || Object.keys(problems.lines).length > 0 || problems.list !== null || problems.retention !== null;

/** What the client withholds on `totalCents` at `percent`; nothing at 0. */
export const retentionOf = (totalCents: number, percent: number): Retention | undefined =>
  percent > 0 ? { percent, amountCents: percentOf(totalCents, percent) } : undefined;

/** What the client pays: the invoice's total less what it withholds. */
export const amountDue = (invoice: Pick<InvoiceDraft, 'totalCents' | 'retention'>): number => invoice.totalCents - (invoice.retention?.amountCents ?? 0);
