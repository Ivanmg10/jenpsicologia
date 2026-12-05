import { formatInvoiceNumber, nextSequence, numberHead } from '../../domain/numbering';
import type { Invoice, Numbering, Settings } from '../../domain/types';

// The numbering builder's rules: what "Siguiente número" means and when a format could print a number twice.

/** The year the next invoice is numbered in: this year, or a later one the series already reached. */
export const numberingYear = (n: Numbering, today: Date): number => Math.max(today.getFullYear(), n.last?.year ?? 0);

/** The series once she types the number she wants next (NaN while the field is empty). */
export const withNext = (n: Numbering, next: number, year: number): Numbering => ({ ...n, last: { year, sequence: next - 1 } });

/** Two series can print the same number when one's head is the other's plus only digits. */
function headsOverlap(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return long.startsWith(short) && /^\d*$/.test(long.slice(short.length));
}

/** Another series, by the name she knows it. */
export interface OtherSeries {
  name: string;
  numbering: Numbering;
}

/** The series in use besides `except`, as `settings` (saved or being edited) set them: general, rectificativas, clinic. */
export function otherSeries(settings: Pick<Settings, 'numbering' | 'rectificationNumbering' | 'clinic'>, except: Invoice['series']): OtherSeries[] {
  const all: (OtherSeries & { series: Invoice['series'] })[] = [
    { series: 'general', name: 'la serie general', numbering: settings.numbering },
    { series: 'rectification', name: 'las rectificativas', numbering: settings.rectificationNumbering },
    ...(settings.clinic?.enabled && settings.clinic.numbering ? [{ series: 'clinic' as const, name: 'la clínica', numbering: settings.clinic.numbering }] : []),
  ];
  return all.filter((s) => s.series !== except).map(({ name, numbering }) => ({ name, numbering }));
}

/** An issued invoice as the checks read it. */
export type IssuedNumber = Pick<Invoice, 'series' | 'year' | 'sequence' | 'number'>;

/**
 * Why saving `series` as `n` could repeat a number already issued (or one another series prints), or null.
 * `issued` holds every invoice issued in the panel, any series, in issue order.
 */
export function numberingProblem(n: Numbering, year: number, series: Invoice['series'], issued: IssuedNumber[], others: OtherSeries[]): string | null {
  const next = nextSequence(n, year);
  if (!Number.isInteger(next) || next < 1) return 'Escribe un número';
  if (!Number.isInteger(n.digits) || n.digits < 1) return 'Escribe cuántos dígitos';
  if (n.yearlyReset && !n.includeYear) return 'Sin el año, empezar de 1 cada año repetiría números';
  // In its own series a number is its place, year and sequence, however it prints: "26-0078" repeats "26-078".
  const latest = issued.filter((i) => i.series === series).at(-1);
  if (latest && (year === latest.year || !n.yearlyReset) && next <= latest.sequence) return `Ya existe: usa ${latest.sequence + 1} o más`;
  // Across series what must never repeat is the printed number (VeriFactu's NumSerieFactura).
  const h = numberHead(n, year);
  const taken = issued.flatMap(({ number }) => {
    const rest = number.startsWith(h) ? number.slice(h.length) : '';
    return /^\d+$/.test(rest) && rest === String(Number(rest)).padStart(n.digits, '0') ? [Number(rest)] : [];
  });
  const highest = Math.max(0, ...taken);
  if (highest >= next) return `Ya existe: usa ${highest + 1} o más`;
  const clash = others.find((o) => headsOverlap(h, numberHead(o.numbering, year)));
  if (clash) return `Usa un prefijo distinto al de ${clash.name}`;
  return null;
}

/** The next number, and the first of next year when the series starts again in January. */
export function numberingPreview(n: Numbering, year: number): { next: string; january: string | null } {
  const next = nextSequence(n, year);
  return {
    next: Number.isInteger(next) && next > 0 ? formatInvoiceNumber(n, next, year) : n.prefix,
    january: n.includeYear && n.yearlyReset ? formatInvoiceNumber(n, 1, year + 1) : null,
  };
}

/** The last number issued in a series: from the panel's invoices, else the one she told it (saved settings). */
export function lastIssued(saved: Numbering, invoices: Invoice[], series: Invoice['series']): string | null {
  const mine = invoices.filter((i) => i.series === series).at(-1);
  if (mine) return mine.number;
  return saved.last && saved.last.sequence > 0 ? formatInvoiceNumber(saved, saved.last.sequence, saved.last.year) : null;
}
