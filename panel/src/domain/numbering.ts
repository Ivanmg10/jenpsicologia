import type { Invoice, Numbering, Settings } from './types';

type SeriesSettings = Pick<Settings, 'numbering' | 'rectificationNumbering' | 'clinic'>;

/** Everything a number prints before its sequence in `year`: the prefix, then the year and a hyphen when it carries one. */
export function numberHead(numbering: Numbering, year: number): string {
  if (!numbering.includeYear) return numbering.prefix;
  return `${numbering.prefix}${numbering.shortYear ? String(year % 100).padStart(2, '0') : year}-`;
}

/** The printed number: "2026-077", "26-077", "F-2026-0077", "077". */
export function formatInvoiceNumber(numbering: Numbering, sequence: number, year: number): string {
  return `${numberHead(numbering, year)}${String(sequence).padStart(numbering.digits, '0')}`;
}

/** The sequence the next invoice dated in `year` takes in this series. */
export function nextSequence(numbering: Numbering, year: number): number {
  const { last } = numbering;
  if (!last) return 1;
  // Numbers must follow the dates: an earlier year would reuse or interleave numbers already issued.
  if (year < last.year) throw new RangeError(`The series already has invoices from ${last.year}; cannot number one from ${year}`);
  return numbering.yearlyReset && year > last.year ? 1 : last.sequence + 1;
}

/** The series once `invoices`, numbered from it in order, are issued. */
export function advanceNumbering(numbering: Numbering, invoices: Pick<Invoice, 'year' | 'sequence'>[]): Numbering {
  const last = invoices.at(-1);
  return last ? { ...numbering, last: { year: last.year, sequence: last.sequence } } : numbering;
}

/** A new rectificativas' series: her general format with the prefix R ("R26-001"), from 1. */
export const rectificationFor = (numbering: Numbering): Numbering => ({ ...numbering, prefix: 'R', last: null });

/** The numbering an invoice of `series` takes its number from. */
export function seriesNumbering(settings: SeriesSettings, series: Invoice['series']): Numbering {
  if (series === 'general') return settings.numbering;
  if (series === 'rectification') return settings.rectificationNumbering;
  if (!settings.clinic?.numbering) throw new Error('La clínica comparte la serie general: no tiene serie propia.');
  return settings.clinic.numbering;
}

/** Her settings with `series` replaced by `numbering` (the clinic has a series only when seriesNumbering finds one). */
export function withSeries<S extends SeriesSettings>(settings: S, series: Invoice['series'], numbering: Numbering): S {
  if (series === 'general') return { ...settings, numbering };
  if (series === 'rectification') return { ...settings, rectificationNumbering: numbering };
  return { ...settings, clinic: { ...settings.clinic!, numbering } };
}

/**
 * Her settings once `issued` are: each series these invoices used moves on to its last one, the others stay as they
 * are. Every invoice must take the next number of its series, in order, so a series never skips or repeats a number.
 * The one rule for every issue path: the store builds each run with it, and issue_invoices applies the same on the server.
 */
export function advanceSeries<S extends SeriesSettings>(
  settings: S,
  issued: Pick<Invoice, 'series' | 'year' | 'sequence' | 'number'>[],
): S {
  let next = settings;
  for (const invoice of issued) {
    const numbering = seriesNumbering(next, invoice.series);
    if (invoice.sequence !== nextSequence(numbering, invoice.year)) throw new RangeError(`La factura ${invoice.number} no sigue a la última de su serie.`);
    next = withSeries(next, invoice.series, advanceNumbering(numbering, [invoice]));
  }
  return next;
}

const allSeries: Invoice['series'][] = ['general', 'clinic', 'rectification'];

/** A series' numbering in whole or partial settings; undefined when they hold none (a clinic sharing the general series). */
function heldNumbering(settings: Partial<SeriesSettings>, series: Invoice['series']): Numbering | undefined {
  if (series === 'general') return settings.numbering;
  if (series === 'rectification') return settings.rectificationNumbering;
  return settings.clinic?.numbering ?? undefined;
}

/**
 * Her settings with every series that has issued invoices standing at its latest one (`invoices` in issue order). Once a
 * series has an invoice only issuing moves it (advanceSeries), so no stale form, typed number or copy rewinds or skips it.
 * The settings row's trigger keep_issued_series applies the same rule on the server.
 */
export function keepIssuedSeries<S extends SeriesSettings>(settings: S, invoices: Pick<Invoice, 'series' | 'year' | 'sequence'>[]): S {
  return allSeries.reduce((next, series) => {
    const numbering = heldNumbering(next, series);
    const latest = invoices.filter((i) => i.series === series).at(-1);
    return numbering && latest ? withSeries(next, series, { ...numbering, last: { year: latest.year, sequence: latest.sequence } }) : next;
  }, settings);
}

/** A settings patch as the panel sends it: a series that has issued invoices goes without `last`, which only issuing sets. */
export function withoutIssuedLast(patch: Partial<Settings>, invoices: Pick<Invoice, 'series'>[]): Partial<Settings> {
  const issued = new Set(invoices.map((i) => i.series));
  // keepIssuedSeries (here, on the copy) and keep_issued_series (on the server) put the series' place back.
  const format = ({ last: _, ...rest }: Numbering) => rest as Numbering;
  const out = { ...patch };
  if (out.numbering && issued.has('general')) out.numbering = format(out.numbering);
  if (out.rectificationNumbering && issued.has('rectification')) out.rectificationNumbering = format(out.rectificationNumbering);
  if (out.clinic?.numbering && issued.has('clinic')) out.clinic = { ...out.clinic, numbering: format(out.clinic.numbering) };
  return out;
}

/**
 * The series a number she already issued belongs to, with that number as its last: "26-077" is a two-digit year, a
 * hyphen and three digits, starting again each year. A group of digits counts as the year only when it is one (a
 * four-digit 20xx, or this or last year's two digits) and follows a non-digit or the start; anything else before the
 * sequence is the prefix. Null when the text does not end in a sequence of at least 1.
 */
export function parseInvoiceNumber(text: string, today = new Date()): Numbering | null {
  const value = text.trim();
  const sequence = /\d+$/.exec(value);
  if (!sequence || Number(sequence[0]) < 1) return null;
  const head = value.slice(0, sequence.index);
  const digits = sequence[0].length;
  const series = (prefix: string, year: number | null, shortYear: boolean): Numbering => ({
    prefix,
    includeYear: year !== null,
    ...(shortYear ? { shortYear } : {}),
    digits,
    yearlyReset: year !== null,
    last: { year: year ?? today.getFullYear(), sequence: Number(sequence[0]) },
  });
  const dated = /^(.*?)(?<!\d)(\d{4}|\d{2})-$/.exec(head);
  if (dated) {
    const [, prefix, year] = dated;
    if (year.length === 4 && year.startsWith('20')) return series(prefix, Number(year), false);
    const thisYear = today.getFullYear();
    const full = [thisYear, thisYear - 1].find((y) => String(y % 100).padStart(2, '0') === year);
    if (year.length === 2 && full !== undefined) return series(prefix, full, true);
  }
  return series(head, null, false);
}
