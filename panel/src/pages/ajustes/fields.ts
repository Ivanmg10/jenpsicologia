import type { WorkingDay } from '../../domain/types';

/** The fictional NIF the test version starts with; Facturación marks it until she types her own. */
export const exampleNif = '12345678Z';

/** What she types in a price field ("45", "45,5", "45.50 €") as cents; NaN when it is not an amount. */
export function parseEuros(text: string): number {
  const clean = text.replace(/[\s€]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return NaN;
  return Math.round(Number(clean) * 100);
}

/** The most a price takes: more is a typo (her sessions cost tens of euros). */
export const maxPriceCents = 999_999;
export const tooHighText = 'Como mucho 9.999,99 €';

/** What is wrong with a price as she typed it (not an amount, or over 9.999,99 €), or null; 0 € is a price. */
export function priceProblem(text: string): string | null {
  const cents = parseEuros(text);
  return Number.isNaN(cents) ? 'Escribe un importe' : cents > maxPriceCents ? tooHighText : null;
}

/** What she types in a percentage field ("15", "62,5", "7 %") as a number; NaN when it is not one (up to 3 digits and 2 decimals). */
export function parsePercent(text: string): number {
  const clean = text.replace(/[\s%]/g, '').replace(',', '.');
  return /^\d{1,3}(\.\d{1,2})?$/.test(clean) ? Number(clean) : NaN;
}

/** A rate as she would type it: "15", "62,5". */
export const percentToInput = (value: number): string => (Number.isNaN(value) ? '' : String(value).replace('.', ','));

/** Cents as she would type them: whole euros without decimals, otherwise two with a comma. */
export const centsToInput = (cents: number): string =>
  Number.isNaN(cents) ? '' : cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace('.', ',');

/** A whole number she types, NaN while the field is empty. */
export const numberOrNaN = (text: string): number => (text.trim() === '' ? NaN : Number(text));

/** Structural equality for plain settings data (objects, arrays, primitives; NaN equals NaN). */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export const weekdayNames = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Why a weekday's ranges cannot be saved (an empty time, an end before its start, two ranges overlapping), or null. */
export function dayProblem(ranges: Pick<WorkingDay, 'start' | 'end'>[]): string | null {
  if (ranges.some((r) => !r.start || !r.end)) return 'Completa las horas';
  if (ranges.some((r) => r.start >= r.end)) return 'El final va después del inicio';
  const sorted = [...ranges].sort((x, y) => x.start.localeCompare(y.start));
  if (sorted.some((r, i) => i > 0 && r.start < sorted[i - 1].end)) return 'Hay tramos que se pisan';
  return null;
}

/** 'HH:MM' plus minutes, on the same day ("10:00" + 55 = "10:55"). */
export function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = (h * 60 + m + minutes) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Working days in a stable order: by weekday, then start time. */
export const sortDays = (days: WorkingDay[]): WorkingDay[] =>
  [...days].sort((x, y) => x.weekday - y.weekday || x.start.localeCompare(y.start));
