import type { IsoDate, Patient } from './domain/types';

// es-ES groups thousands only from five digits ("1455 €"); useGrouping 'always' groups from four. Its string values
// need Chrome 106, Safari 16.4 or Firefox 116: an older engine reads 'always' as true, keeps the five-digit rule and so
// gets de-DE instead, which writes euros with the same symbols and groups from four.
const groupsFromFour = new Intl.NumberFormat('es-ES', { useGrouping: 'always' }).format(1000) === '1.000';

/** A euro formatter that always groups thousands ("1.455 €"); `locale` defaults to the one this engine needs. */
export const euroFormat = (options: Intl.NumberFormatOptions, locale = groupsFromFour ? 'es-ES' : 'de-DE'): Intl.NumberFormat =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', useGrouping: 'always', ...options });

const eurosWhole = euroFormat({ maximumFractionDigits: 0 });
const eurosExact = euroFormat({ minimumFractionDigits: 2 });

/** 123000 cents as "1.230 €": whole euros drop the decimals, any other amount shows both ("1.249,50 €"). */
export const euros = (cents: number): string => (cents % 100 === 0 ? eurosWhole : eurosExact).format(cents / 100);
/** Always two decimals, for invoices: "1.230,00 €". */
export const eurosInvoice = (cents: number): string => eurosExact.format(cents / 100);
/** A rate as she writes it: "15", "7,5". */
export const percentNumber = (value: number): string => value.toLocaleString('es-ES', { maximumFractionDigits: 2 });

const local = (date: IsoDate) => new Date(`${date}T12:00:00`);
/** "30/11/2026". */
export const dateShort = (date: IsoDate): string => date.split('-').reverse().join('/');
/** "lun 23". */
export const dayShort = (date: IsoDate): string =>
  `${local(date).toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')} ${Number(date.slice(8))}`;
/** "lun 28 dic": for a day outside the month on screen. */
export const dayMonthShort = (date: IsoDate): string =>
  `${dayShort(date)} ${local(date).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}`;
/** "lunes, 23 de noviembre". */
export const dayLong = (date: IsoDate): string => local(date).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
/** "4 de marzo de 2025". */
export const dateLong = (date: IsoDate): string => local(date).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
/** "noviembre 2026" (es-ES alone writes "noviembre de 2026"). */
export const monthLong = (month: string): string => `${local(`${month}-01`).toLocaleDateString('es-ES', { month: 'long' })} ${month.slice(0, 4)}`;

/** Today on her calendar, 'YYYY-MM-DD'. */
export const todayIso = (now = new Date()): IsoDate =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/** Initials in discreet mode, the full name otherwise. */
export const displayName = (patient: Pick<Patient, 'name'>, discreet: boolean): string =>
  discreet ? patient.name.split(/\s+/).map((w) => `${w[0]}.`).join(' ') : patient.name;
