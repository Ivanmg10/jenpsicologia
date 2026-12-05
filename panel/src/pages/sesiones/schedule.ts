import { isCurrent } from '../../domain/patientStatus';
import { isBillable, isReport } from '../../domain/sessions';
import type { IsoDate, Month, Patient, Session, Settings } from '../../domain/types';

// Calendar arithmetic and session read-outs shared by Hoy, Sesiones, Nueva sesión and the patient file.
// Dates are her local calendar days ('YYYY-MM-DD'); times are 'HH:MM'.

type Hours = Settings['hours'];

const utc = (date: IsoDate) => new Date(`${date}T00:00:00Z`);
const iso = (d: Date): IsoDate => d.toISOString().slice(0, 10);

export const addDays = (date: IsoDate, days: number): IsoDate => {
  const d = utc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
};

/** 1 = Monday … 7 = Sunday, as in WorkingDay. */
export const weekday = (date: IsoDate): number => utc(date).getUTCDay() || 7;
export const mondayOf = (date: IsoDate): IsoDate => addDays(date, 1 - weekday(date));
export const weekDays = (monday: IsoDate): IsoDate[] => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

export const monthOf = (date: IsoDate): Month => date.slice(0, 7);
/** Counted in months, not through Date.UTC, which reads years below 100 as 19xx. */
export const addMonths = (month: Month, n: number): Month => {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}`;
};

/** The years a year picker offers: this one and every year `dates` (days or months) fall in, newest first. */
export const yearsOf = (dates: string[], today: IsoDate): string[] => [...new Set([today.slice(0, 4), ...dates.map((d) => d.slice(0, 4))])].sort().reverse();

/** Sesiones' month for every month at once, under Sin cobrar: where Hoy's "cobros pendientes" opens. */
export const EVERY_MONTH = 'todos';

/** The years the calendar opens: a link or a jump outside them (a typo, 9999-12 then "next") falls back to today. */
export const FIRST_YEAR = 1900;
export const LAST_YEAR = 2999;
const inYears = (value: string) => Number(value.slice(0, 4)) >= FIRST_YEAR && Number(value.slice(0, 4)) <= LAST_YEAR;
/** A month the calendar can show: YYYY-MM, a real month, within the years above. */
export const isShownMonth = (value: string | null): value is Month => !!value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && inYears(value);
/** A real day (not 2026-02-30) within the years above. */
export const isShownDay = (value: string | null): value is IsoDate =>
  !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && inYears(value) && !Number.isNaN(utc(value).getTime()) && iso(utc(value)) === value;

export const minutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};
export const hhmm = (mins: number): string => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/** Local wall-clock time of `now`, 'HH:MM'. */
export const clock = (now: Date): string => hhmm(now.getHours() * 60 + now.getMinutes());

export const byDateTime = (a: Session, b: Session): number => (a.date + a.time).localeCompare(b.date + b.time);

/** The next session still to come at `today` `time`: a later day, or later today (one without a time takes its day). */
export const nextSession = (sessions: Session[], today: IsoDate, time: string): Session | undefined =>
  sessions.filter((s) => s.status === 'upcoming' && (s.date > today || (s.date === today && (!s.time || s.time > time)))).sort(byDateTime)[0];

/** Her working spans on that date (a weekday may have several, e.g. morning and afternoon). */
export const spansOn = (hours: Hours, date: IsoDate) => hours.days.filter((d) => d.weekday === weekday(date));

/** A session of her usual length starting at `time` fits inside her hours that day. */
export const isOpen = (hours: Hours, date: IsoDate, time: string): boolean =>
  spansOn(hours, date).some((d) => minutes(time) >= minutes(d.start) && minutes(time) + hours.sessionMinutes <= minutes(d.end));

/** Sessions that overlap a session of her usual length starting at date and time (an informe takes no time). */
export const clashes = (sessions: Session[], date: IsoDate, time: string, sessionMinutes: number, ignoreId?: string): Session[] =>
  sessions.filter((s) => s.id !== ignoreId && !isReport(s) && s.date === date && Math.abs(minutes(s.time) - minutes(time)) < sessionMinutes);

/** The first slot in her hours, after `now`, with no session in it. Null when she has no hours set. */
export function nextFreeSlot(sessions: Session[], hours: Hours, now: Date): { date: IsoDate; time: string } | null {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const nowMinutes = minutes(clock(now));
  // A year of days always contains every weekday, so a free slot exists within it whenever she has any hours.
  for (let i = 0; i < 366; i++) {
    const date = addDays(today, i);
    const spans = spansOn(hours, date).sort((a, b) => minutes(a.start) - minutes(b.start));
    for (const span of spans) {
      for (let t = minutes(span.start); t + hours.sessionMinutes <= minutes(span.end); t += hours.sessionMinutes) {
        if (i === 0 && t <= nowMinutes) continue;
        if (clashes(sessions, date, hhmm(t), hours.sessionMinutes).length === 0) return { date, time: hhmm(t) };
      }
    }
  }
  return null;
}

/** Every week (or every `weeks` weeks) on the same weekday from `start` up to and including `until`. */
export function weeklyDates(start: IsoDate, until: IsoDate, weeks = 1): IsoDate[] {
  const dates: IsoDate[] = [];
  for (let d = start; d <= until; d = addDays(d, 7 * weeks)) dates.push(d);
  return dates;
}

/** The week grid has one row per hour, whatever her session length: with 55-minute sessions a 16:00 one sits in the
 * 16:00 row, not in a "15:30" one. */
const GRID_STEP = 60;

/** The row times of a week grid: her hours, stretched to show any session (or calendar event) booked outside them. A
 * session without a time (imported from Notion) has no row here: the grid shows it in its "Sin hora" row. */
export function gridTimes(hours: Hours, sessions: Pick<Session, 'time'>[]): string[] {
  const len = hours.sessionMinutes;
  const timed = sessions.filter((s) => s.time);
  const starts = [...hours.days.map((d) => minutes(d.start)), ...timed.map((s) => minutes(s.time))];
  const ends = [...hours.days.map((d) => minutes(d.end)), ...timed.map((s) => minutes(s.time) + len)];
  if (starts.length === 0) return [];
  const first = Math.floor(Math.min(...starts) / GRID_STEP) * GRID_STEP;
  const times: string[] = [];
  for (let t = first; t < Math.max(...ends); t += GRID_STEP) times.push(hhmm(t));
  return times;
}

/** The first and last day of a month, as a calendar window. */
export const monthRange = (month: Month): { from: IsoDate; to: IsoDate } => ({ from: `${month}-01`, to: addDays(`${addMonths(month, 1)}-01`, -1) });

/** Where a session dropped on a week-grid row starts: that row's hour, keeping its own minutes (one without a time
 * takes the hour itself), so 16:30 dropped on the 18:00 row becomes 18:30. */
export const dropTime = (session: Pick<Session, 'time'>, rowTime: string): string =>
  hhmm(Math.floor(minutes(rowTime) / GRID_STEP) * GRID_STEP + (session.time ? minutes(session.time) % GRID_STEP : 0));

/** Index of the grid row (its hour) a session starts in. */
export const rowOf = (times: string[], time: string): number => Math.floor((minutes(time) - minutes(times[0])) / GRID_STEP);

export type SessionState = 'upcoming' | 'noShow' | 'paid' | 'unpaid';
export const sessionState = (s: Session): SessionState =>
  s.status === 'upcoming' ? 'upcoming' : s.status === 'noShow' && !s.noShowBillable ? 'noShow' : s.payment ? 'paid' : 'unpaid';

/** A session whose day has passed and nobody marked Hecha or No acude (an informe takes no marking). */
export const isUnmarked = (s: Session, today: IsoDate): boolean => s.status === 'upcoming' && !isReport(s) && s.date < today;

/** Held (or a billed no-show), not paid yet. */
export const isUnpaid = (s: Session): boolean => s.status !== 'upcoming' && isBillable(s) && s.payment === null;

export interface ListTotals {
  /** Billable sessions; billable informes are counted apart. */
  count: number;
  reports: number;
  /** Sessions and informes. */
  cents: number;
  paidCents: number;
  pendingCents: number;
}

/** The total row under a list of sessions: unbilled no-shows count for nothing. */
export function listTotals(sessions: Session[]): ListTotals {
  const billable = sessions.filter(isBillable);
  const sum = (list: Session[]) => list.reduce((total, s) => total + s.priceCents, 0);
  return {
    ...kindCounts(billable),
    cents: sum(billable),
    paidCents: sum(billable.filter((s) => s.payment !== null)),
    pendingCents: sum(billable.filter(isUnpaid)),
  };
}

/** How many sessions and informes a list holds, for countText. */
export const kindCounts = (list: Pick<Session, 'kind'>[]): { count: number; reports: number } => ({
  count: list.filter((s) => !isReport(s)).length,
  reports: list.filter(isReport).length,
});

/** "4 sesiones · 1 informe": the sessions, then the informes when there are any ("1 informe" alone without sessions). */
export function countText({ count, reports }: { count: number; reports: number }): string {
  const sessions = `${count} ${count === 1 ? 'sesión' : 'sesiones'}`;
  const informes = `${reports} ${reports === 1 ? 'informe' : 'informes'}`;
  return reports === 0 ? sessions : count === 0 ? informes : `${sessions} · ${informes}`;
}

/** "45", "45,5" or "45.50" euros as cents; null when it is not an amount. */
export function parseEuros(text: string): number | null {
  const value = text.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}

/** Cents as the plain number a price field shows: 4500 as "45", 4550 as "45,5". */
export const eurosField = (cents: number): string => String(cents / 100).replace('.', ',');

/** Current patients (Activo or Seguimiento) not archived, the one seen most recently (up to today) first, then by name. */
export function recentFirst(patients: Patient[], sessions: Session[], today: IsoDate): Patient[] {
  const last = new Map<string, string>();
  for (const s of sessions) if (s.date <= today && (last.get(s.patientId) ?? '') < s.date) last.set(s.patientId, s.date);
  return patients
    .filter(isCurrent)
    .sort((a, b) => (last.get(b.id) ?? '').localeCompare(last.get(a.id) ?? '') || a.name.localeCompare(b.name, 'es'));
}

/** Accent- and case-insensitive text for search. */
export const fold = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
