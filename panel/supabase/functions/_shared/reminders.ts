// Automatic email reminders: reminder-drain, woken every 15 minutes by pg_cron while an account has them on
// (supabase/migrations/20261130140000_reminders.sql). For each upcoming session starting within her window it sends one
// email through Resend's HTTP API and marks the session (remindedAt, reminderChannel 'email'), so no session is reminded
// twice; a send that fails is tried again on the next run. Without RESEND_API_KEY it sends nothing: not_configured.
// The templates are filled as the panel fills them for WhatsApp (panel/src/domain/reminders.ts): the patient's first name,
// the day as "lunes 1 de diciembre", the time as HH:MM, Online or Presencial; a minor's reminder goes to the tutor, with
// her minors' template and the tutor's first name. Without saved reminder settings, nothing is sent.

import { resendApi } from './config.ts';
import { EmailError } from './errors.ts';
import { isDatabaseCall, json, logFailure } from './http.ts';
import { isIsoDate, localParts } from './time.ts';
import type { Deps, Handler } from './types.ts';

/** settings.reminders, shared with the panel (Ajustes > Recordatorios): the messages, how many hours ahead, the automatic email. */
export interface ReminderSettings {
  /** To the patient. Placeholders: {nombre} {dia} {hora} {modalidad} {enlace}. */
  template: string;
  /** To a minor's tutor. Placeholders: {tutor} {nombre} {dia} {hora} {modalidad} {enlace}. */
  templateMinor: string;
  windowHours: number;
  emailAuto: boolean;
}

// The panel's defaults (panel/src/domain/reminders.ts), word for word.
export const defaultReminderTemplate =
  'Hola {nombre}, te recuerdo tu cita del {dia} a las {hora} ({modalidad}). Si no puedes venir, avísame cuanto antes. Un saludo, Jennifer';
export const defaultMinorTemplate =
  'Hola {tutor}, te recuerdo la cita de {nombre} del {dia} a las {hora} ({modalidad}). Si no puede venir, avísame cuanto antes. Un saludo, Jennifer';
export const defaultReminders: ReminderSettings = { template: defaultReminderTemplate, templateMinor: defaultMinorTemplate, windowHours: 48, emailAuto: false };

/** Her sessions' clock: a session's date and time are wall-clock times in Murcia. */
export const TIME_ZONE = 'Europe/Madrid';
export const SUBJECT = 'Recordatorio de tu cita';

/** Her reminder settings from settings.data: the defaults for anything unset (an empty template too), and no automatic
 *  email until she has saved it on. */
export function readReminders(settings: Record<string, unknown> | null): ReminderSettings {
  const saved = (settings?.reminders ?? {}) as Partial<Record<keyof ReminderSettings, unknown>>;
  const text = (value: unknown, fallback: string) => (typeof value === 'string' && value.trim() ? value : fallback);
  return {
    template: text(saved.template, defaultReminderTemplate),
    templateMinor: text(saved.templateMinor, defaultMinorTemplate),
    windowHours: typeof saved.windowHours === 'number' && Number.isFinite(saved.windowHours) && saved.windowHours > 0 ? saved.windowHours : defaultReminders.windowHours,
    emailAuto: saved.emailAuto === true,
  };
}

const weekdays = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "lunes 1 de diciembre" for '2026-12-01'. */
export function dayText(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${weekdays[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]} ${day} de ${months[month - 1]}`;
}

export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? '';

export interface ReminderSession {
  date: string;
  time: string;
  modality: string;
}

/** A template for a session with no video call link: a line with only {enlace} and her own words goes (as in the panel). */
const withoutLink = (template: string): string =>
  template
    .split('\n')
    .filter((line) => !line.includes('{enlace}') || /\{(tutor|nombre|dia|hora|modalidad)\}/.test(line))
    .join('\n')
    .trimEnd();

/**
 * The template with {nombre} {dia} {hora} {modalidad} filled in, {tutor} when a tutor's name is given (a minor's
 * template), and {enlace} with the patient's video call link when the session is online, every time each appears;
 * anything else stays as written.
 */
export function fillTemplate(template: string, patientName: string, session: ReminderSession, tutorName?: string, meetLink?: string): string {
  const link = session.modality === 'inPerson' ? undefined : meetLink;
  const values: Record<string, string | undefined> = {
    // An adult's message has no tutor: {tutor} reads as nothing, as in the panel's WhatsApp text.
    tutor: tutorName === undefined ? '' : firstName(tutorName),
    enlace: link ?? '',
    nombre: firstName(patientName),
    dia: dayText(session.date),
    hora: session.time,
    modalidad: session.modality === 'inPerson' ? 'Presencial' : 'Online',
  };
  return (link ? template : withoutLink(template)).replace(/\{(tutor|nombre|dia|hora|modalidad|enlace)\}/g, (placeholder, key: string) => values[key] ?? placeholder);
}

/** The instant a wall-clock date and time on that clock stand for (the later one, if the clock repeats it). */
export function zonedInstant(date: string, time: string, timeZone = TIME_ZONE): Date {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const offset = (instant: number) => {
    const p = localParts(new Date(instant), timeZone);
    return Date.parse(`${p.date}T${p.time}:00Z`) - instant;
  };
  const guess = wall - offset(wall);
  return new Date(wall - offset(guess));
}

const looksLikeEmail = (value: unknown): value is string => typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/** Where a patient's reminder goes: a minor's (a patient with a tutor) only to the tutor's address, never the child's. */
export function recipient(patient: Record<string, unknown>): string | null {
  const tutor = patient.tutor as Record<string, unknown> | undefined;
  const address = tutor ? tutor.email : patient.email;
  return looksLikeEmail(address) ? address.trim() : null;
}

export interface DueReminder {
  sessionId: string;
  /** The appointment the email names: the mark goes on it only if the session still is there. */
  date: string;
  time: string;
  /** The row's last change: part of the Idempotency-Key, so a session moved away and back is reminded again. */
  updatedAt: string;
  to: string;
  text: string;
}

/**
 * The reminders due now: sessions still upcoming (no informe), with a time, starting after now and at most windowHours
 * ahead, not reminded yet (by email or WhatsApp; moving a session clears that), of a patient on file (not archived) with
 * an address: the patient's, or for a minor the tutor's, with her minors' template.
 */
export function dueReminders(sessions: Record<string, unknown>[], patients: Map<string, Record<string, unknown>>, settings: ReminderSettings, now: Date): DueReminder[] {
  const due: DueReminder[] = [];
  for (const s of sessions) {
    if (s.status !== 'upcoming' || s.kind === 'report' || s.remindedAt) continue;
    if (!isIsoDate(s.date) || typeof s.time !== 'string' || !/^\d{2}:\d{2}$/.test(s.time)) continue;
    const ahead = zonedInstant(s.date, s.time).getTime() - now.getTime();
    if (ahead <= 0 || ahead > settings.windowHours * 3_600_000) continue;
    const patient = patients.get(String(s.patientId));
    if (!patient || patient.archived) continue;
    const to = recipient(patient);
    if (!to) continue;
    const tutor = patient.tutor as { name?: unknown } | undefined;
    const session = { date: s.date, time: s.time, modality: String(s.modality) };
    const meetLink = typeof patient.meetLink === 'string' && patient.meetLink ? patient.meetLink : undefined;
    const text = tutor
      ? fillTemplate(settings.templateMinor, String(patient.name ?? ''), session, String(tutor.name ?? ''), meetLink)
      : fillTemplate(settings.template, String(patient.name ?? ''), session, undefined, meetLink);
    due.push({ sessionId: String(s.id), date: s.date, time: s.time, updatedAt: String(s.updatedAt ?? ''), to, text });
  }
  return due;
}

export interface ReminderSummary {
  status: 'ok' | 'not_configured' | 'rate_limited';
  sent: number;
  failed: number;
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Sends one email (https://resend.com/docs/api-reference/emails/send-email). The Idempotency-Key is the message's own
 * hash: two runs sending the same reminder within Resend's 24 hours (one whose mark was lost, two at once) send it once.
 */
async function sendEmail(deps: Deps, apiKey: string, owner: string, reminder: DueReminder, body: Record<string, unknown>): Promise<void> {
  const response = await deps.fetch(`${resendApi(deps.env)}/emails`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `eden-reminder-${await sha256(`${owner}/${reminder.sessionId}/${reminder.updatedAt}/${JSON.stringify(body)}`)}`,
    },
    body: JSON.stringify(body),
  });
  if (response.ok) return;
  // Resend's errors carry a name (rate_limit_exceeded, validation_error); the message can quote the address: not kept.
  let code = 'unknown';
  try {
    const error = (await response.json()) as { name?: unknown };
    if (typeof error?.name === 'string') code = error.name;
  } catch {
    // Not JSON: the status says enough.
  }
  throw new EmailError(response.status, code);
}

/** One run over every account with automatic email reminders on. */
export async function sendReminders(deps: Deps): Promise<ReminderSummary> {
  const apiKey = deps.env('RESEND_API_KEY')?.trim();
  const from = (deps.env('REMINDER_FROM')?.trim() || deps.env('SMTP_SENDER_EMAIL')?.trim()) ?? '';
  const summary: ReminderSummary = { status: 'ok', sent: 0, failed: 0 };
  if (!apiKey || !from) return { ...summary, status: 'not_configured' };
  const now = deps.now();
  for (const { owner, settings: data } of await deps.db.reminderOwners()) {
    const settings = readReminders(data);
    if (!settings.emailAuto) continue;
    const until = new Date(now.getTime() + settings.windowHours * 3_600_000);
    const sessions = await deps.db.upcomingSessions(owner, localParts(now, TIME_ZONE).date, localParts(until, TIME_ZONE).date);
    const patients = new Map<string, Record<string, unknown>>();
    for (const id of new Set(sessions.map((s) => String(s.patientId)))) {
      const patient = await deps.db.record(owner, 'patient', id);
      if (patient) patients.set(id, patient);
    }
    // Replies go to her: the address her invoices print.
    const herEmail = (data?.fiscal as { email?: unknown } | undefined)?.email;
    const replyTo = looksLikeEmail(herEmail) ? herEmail.trim() : undefined;
    for (const reminder of dueReminders(sessions, patients, settings, now)) {
      try {
        await sendEmail(deps, apiKey, owner, reminder, { from, to: reminder.to, subject: SUBJECT, text: reminder.text, ...(replyTo && { reply_to: replyTo }) });
      } catch (error) {
        summary.failed++;
        logFailure('reminder-drain', error);
        // Too many requests: the rest wait for the next run.
        if (error instanceof EmailError && error.status === 429) return { ...summary, status: 'rate_limited' };
        continue;
      }
      summary.sent++;
      try {
        await deps.db.markReminded(owner, reminder.sessionId, deps.now(), reminder.date, reminder.time);
      } catch (error) {
        // Sent but not marked: the next run sends nothing new (same Idempotency-Key within 24 h) and marks it then.
        logFailure('reminder-drain', error);
      }
    }
  }
  return summary;
}

/** reminder-drain: only the database calls it, with a secret key on apikey. It answers with the run's summary once done,
 *  and the run goes on to the end if the caller stops waiting (pg_net's short timeout). */
export const reminderDrain: Handler = async (req, deps) => {
  if (!isDatabaseCall(req, deps)) return json({ error: 'auth' }, 401);
  const run = sendReminders(deps);
  deps.background(run.catch(() => undefined));
  return json(await run);
};
