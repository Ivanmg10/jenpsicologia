import { modalityLabel } from './labels';
import type { IsoDate, Patient, ReminderSettings, Session } from './types';

// Session reminders: which sessions are due one, the number to send it to and the message, from her template
// (Ajustes > Recordatorios). Hoy sends them by WhatsApp in one tap; the email sender reads the same template.

export const defaultReminderTemplate =
  'Hola {nombre}, te recuerdo tu cita del {dia} a las {hora} ({modalidad}). Si no puedes venir, avísame cuanto antes. Un saludo, Jennifer';

/** A minor's reminder goes to the tutor, so it greets the tutor and names the child. */
export const defaultReminderTemplateMinor =
  'Hola {tutor}, te recuerdo la cita de {nombre} del {dia} a las {hora} ({modalidad}). Si no puede venir, avísame cuanto antes. Un saludo, Jennifer';

export const reminderWindows = [24, 48, 72] as const;

export const defaultReminders: ReminderSettings = { template: defaultReminderTemplate, templateMinor: defaultReminderTemplateMinor, windowHours: 48, emailAuto: false };

/** Her reminder settings, with the defaults for what she has not set. */
export const remindersOf = (settings: { reminders?: Partial<ReminderSettings> }): ReminderSettings => ({ ...defaultReminders, ...settings.reminders });

/** The placeholders a template may use, as Ajustes lists them. */
export const placeholders = ['{nombre}', '{dia}', '{hora}', '{modalidad}', '{enlace}'] as const;
/** A minor's message may also name the tutor. */
export const placeholdersMinor = ['{tutor}', ...placeholders] as const;

/** What in braces would reach the patient as written: {Nombre}, {desconocido}, or {tutor} in an adult's message. */
export function strayPlaceholders(template: string, allowed: readonly string[]): string[] {
  return [...new Set(template.match(/\{[^{}\n]*\}/g) ?? [])].filter((p) => !allowed.includes(p));
}

/** When a session starts on her clock; null for one with no time (an informe, or one imported without it). */
export const startOf = (session: Pick<Session, 'date' | 'time'>): Date | null => (session.time ? new Date(`${session.date}T${session.time}:00`) : null);

/**
 * A phone number as wa.me takes it: digits only, with the country code. A Spanish number written without one (nine
 * digits starting 6, 7, 8 or 9) takes 34; "+" or "00" means she wrote the country code herself. Null when it cannot be
 * a phone number.
 */
export function waPhone(phone: string | undefined): string | null {
  // Up to the first digit or "+": "(+33) 6…" is as international as "+33 6…".
  const text = phone?.replace(/^[^\d+]+/, '') ?? '';
  const digits = text.replace(/\D/g, '');
  const international = text.startsWith('+') ? digits : digits.startsWith('00') ? digits.slice(2) : null;
  if (international !== null) return international.length >= 8 && international.length <= 15 ? international : null;
  if (/^[6789]\d{8}$/.test(digits)) return `34${digits}`;
  if (/^34[6789]\d{8}$/.test(digits)) return digits;
  return null;
}

/** The phone a reminder goes to: a minor's goes to the tutor (the patient's own number is not used), anyone else's to them. */
export const reminderPhone = (patient: Pick<Patient, 'phone' | 'tutor'>): string | null => waPhone(patient.tutor ? patient.tutor.phone : patient.phone);

const weekdays = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "lunes 1 de diciembre". */
export function dayText(date: IsoDate): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${weekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} de ${months[m - 1]}`;
}

const firstName = (name: string | undefined) => name?.trim().split(/\s+/)[0] ?? '';

/**
 * A template for a session with no video call link: a line holding only {enlace} and her own words ("Enlace: {enlace}")
 * goes; one that says anything else about the session stays, without the link.
 */
const withoutLink = (template: string): string =>
  template
    .split('\n')
    .filter((line) => !line.includes('{enlace}') || /\{(tutor|nombre|dia|hora|modalidad)\}/.test(line))
    .join('\n')
    .trimEnd();

/**
 * Her template with the session's values: {nombre} the patient's first name, {tutor} a minor's tutor's, {dia}, {hora},
 * {modalidad}, and {enlace} the patient's video call link when the session is online.
 */
export function reminderText(template: string, patient: Pick<Patient, 'name' | 'meetLink'> & { tutor?: { name?: string } }, session: Pick<Session, 'date' | 'time' | 'modality'>): string {
  const link = session.modality === 'online' ? patient.meetLink : undefined;
  const values: Record<string, string> = {
    '{enlace}': link ?? '',
    '{tutor}': firstName(patient.tutor?.name),
    '{nombre}': firstName(patient.name),
    '{dia}': dayText(session.date),
    '{hora}': session.time,
    '{modalidad}': modalityLabel[session.modality],
  };
  return (link ? template : withoutLink(template)).replace(/\{(tutor|nombre|dia|hora|modalidad|enlace)\}/g, (placeholder) => values[placeholder]);
}

/**
 * The link that opens WhatsApp on that chat with the message written. On a phone, wa.me opens the app. On a computer wa.me
 * hands over to the installed WhatsApp, whatever number it is on, so the link goes to WhatsApp Web, which stays in the
 * panel's own browser profile and uses the number linked there.
 */
export const whatsAppLink = (phone: string, text: string, onPhone: boolean): string =>
  onPhone ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}` : `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`;

export interface Reminder {
  session: Session;
  patient: Patient;
  /** For wa.me; null when the patient (or a minor's tutor) has no usable number. */
  phone: string | null;
  text: string;
}

export interface Reminders {
  /** Still to remind, with a number: Hoy offers WhatsApp. */
  due: Reminder[];
  /** Reminded already, by WhatsApp or by email. */
  reminded: Reminder[];
  /** Still to remind, but no number to send it to. */
  noPhone: Reminder[];
}

/**
 * The sessions a reminder is for: still to come (upcoming, not an informe), starting after `now` and within her window,
 * soonest first. A session with no time is left out: a reminder says when.
 */
export function reminders(sessions: Session[], patients: Patient[], now: Date, settings: ReminderSettings): Reminders {
  const byId = new Map(patients.map((p) => [p.id, p]));
  const until = now.getTime() + settings.windowHours * 3_600_000;
  const out: Reminders = { due: [], reminded: [], noPhone: [] };
  const inWindow = sessions
    .filter((s) => s.status === 'upcoming' && s.kind !== 'report')
    .map((session) => ({ session, start: startOf(session)?.getTime() }))
    .filter((x): x is { session: Session; start: number } => x.start !== undefined && x.start > now.getTime() && x.start <= until)
    .sort((a, b) => a.start - b.start);
  for (const { session } of inWindow) {
    const patient = byId.get(session.patientId);
    // Archived: no reminder (the email sender skips them too).
    if (!patient || patient.archived) continue;
    const reminder = { session, patient, phone: reminderPhone(patient), text: reminderText(patient.tutor ? settings.templateMinor : settings.template, patient, session) };
    if (session.remindedAt) out.reminded.push(reminder);
    else if (reminder.phone) out.due.push(reminder);
    else out.noPhone.push(reminder);
  }
  return out;
}

/** `next` as saved: moved to another day or time since its reminder, it is due one again, unless this save reminds it. */
export function movedSinceReminder(previous: Session | undefined, next: Session): Session {
  const moved = previous?.remindedAt && (previous.date !== next.date || previous.time !== next.time);
  if (!moved || next.remindedAt !== previous.remindedAt) return next;
  const { remindedAt: _at, reminderChannel: _channel, ...rest } = next;
  return rest;
}
