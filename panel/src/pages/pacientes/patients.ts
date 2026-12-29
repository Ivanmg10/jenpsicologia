import { foreignIdProblem, idProblem, normalizeId } from '../../domain/idDocument';
import { meetUrl } from '../../domain/meet';
import { isMonthOnly, isReport, sinceDay } from '../../domain/sessions';
import type { ForeignId, IsoDate, Modality, Month, Patient, PaymentMethod, Session, Settings } from '../../domain/types';
import { dateLong, dateShort, monthLong, todayIso } from '../../format';
import { maxPriceCents, tooHighText } from '../ajustes/fields';
import { eurosField, fold, isShownDay, isUnpaid, parseEuros } from '../sesiones/schedule';

/** "Calle Mayor 3, 30001 Murcia (Murcia)": the address lines as one, or '' when none is given. */
export function addressText(a: { address?: string; postalCode?: string; city?: string; province?: string }): string {
  const place = [a.postalCode, a.city].filter(Boolean).join(' ');
  const withProvince = a.province && a.province !== a.city ? `${place}${place ? ' ' : ''}(${a.province})` : place;
  return [a.address, withProvince].filter(Boolean).join(', ');
}

/** Whether a patient leaves the lists: archived because invoices name them. */
export const isArchived = (p: Patient): boolean => p.archived === true;

/** The DNI an invoice needs is missing: the tutor's for a minor, the patient's otherwise. */
export const missingDni = (p: Patient): boolean => (p.tutor ? !p.tutor.dni : !p.dni);

/** What their document is called: "DNI" while each of these is to show a DNI or NIE, "documento(s)" once one has another. */
export const documentName = (list: Patient[], many = false): string => (list.every((p) => !(p.tutor ?? p).foreignId) ? 'DNI' : many ? 'documentos' : 'documento');

export const nextPatientNumber = (patients: Patient[]): number => Math.max(0, ...patients.map((p) => p.number)) + 1;

/** Name, phone or DNI contains the query, ignoring accents, case and spaces in numbers. */
export function matchesPatient(p: Patient, query: string): boolean {
  const q = fold(query.trim());
  if (!q) return true;
  const digits = q.replace(/\s/g, '');
  return fold(p.name).includes(q) || (!!p.phone && p.phone.replace(/\s/g, '').includes(digits)) || (!!p.dni && fold(p.dni).includes(digits));
}

export interface PatientStats {
  /** Sessions this month that she held or will hold (no-shows and informes left out). */
  month: number;
  /** Held and not paid, any month. */
  pendingCents: number;
  last: IsoDate | null;
}

export function statsByPatient(sessions: Session[], month: Month): Map<string, PatientStats> {
  const stats = new Map<string, PatientStats>();
  for (const s of sessions) {
    const st = stats.get(s.patientId) ?? { month: 0, pendingCents: 0, last: null };
    if (s.date.startsWith(month) && s.status !== 'noShow' && !isReport(s)) st.month += 1;
    if (isUnpaid(s)) st.pendingCents += s.priceCents;
    if (!st.last || st.last < s.date) st.last = s.date;
    stats.set(s.patientId, st);
  }
  return stats;
}

/** The file's "Desde" (an arrival, or `since`): "4 de marzo de 2025", or "Marzo 2025" when only the month is known. */
export function sinceText(since: Patient['since']): string {
  if (!since) return '';
  if (!isMonthOnly(since)) return dateLong(since);
  const month = monthLong(since);
  return month.charAt(0).toUpperCase() + month.slice(1);
}

/** How Pacientes orders its list (`?orden=`): by name, or by arrival, the most recent or the oldest first. */
export type PatientOrder = 'nombre' | 'recientes' | 'antiguos';

/** Each patient's first session in the panel (an informe is no session). */
function firstSessions(sessions: Session[]): Map<string, IsoDate> {
  const first = new Map<string, IsoDate>();
  for (const s of sessions) if (!isReport(s) && (first.get(s.patientId) ?? '9999') > s.date) first.set(s.patientId, s.date);
  return first;
}

/**
 * When a patient arrived: the earlier of `since` (her Primera sesión) and their first session in the panel, else none (a
 * patient with nothing booked yet). Imported patients may have only their latest sessions in the panel, so `since` can
 * be the earlier one. A month alone (an older import, which took it from a session) is that first session's day when it
 * falls in or before that month; otherwise only the month is known, and it is returned as such.
 */
function arrival(since: Patient['since'], first: IsoDate | undefined): IsoDate | Month | null {
  if (since && isMonthOnly(since)) return first && first.slice(0, 7) <= since ? first : since;
  return [since, first].filter((d): d is IsoDate => !!d).sort()[0] ?? null;
}

/** A patient's first session in the panel, or null. */
export const firstSessionOf = (patient: Patient, sessions: Session[]): IsoDate | null => firstSessions(sessions).get(patient.id) ?? null;

/** A patient's arrival as their file's "Desde" shows it (sinceText): the day, or a month alone. */
export const arrivalOf = (patient: Patient, sessions: Session[]): IsoDate | Month | null => arrival(patient.since, firstSessions(sessions).get(patient.id));

/** Each patient's arrival day, as Pacientes orders them: a month alone counts from its first day. */
export function arrivals(patients: Patient[], sessions: Session[]): Map<string, IsoDate | null> {
  const first = firstSessions(sessions);
  return new Map(patients.map((p) => [p.id, sinceDay(arrival(p.since, first.get(p.id)))]));
}

/** What the form says when the Primera sesión she types comes after a session she already has: the order takes the first. */
export const sinceNote = (since: string, firstSession: IsoDate | null | undefined): string | null =>
  since && !isMonthOnly(since) && firstSession && since > firstSession ? `Tiene sesiones desde el ${dateShort(firstSession)}; para el orden cuenta la primera.` : null;

/**
 * The list in her order. By arrival: by that day, then by patient number (her numbers follow arrival); a patient with no
 * day yet has just arrived, so counts as the newest. By name: alphabetical, as Spanish sorts it.
 */
export function sortPatients(list: Patient[], order: PatientOrder, sessions: Session[]): Patient[] {
  if (order === 'nombre') return [...list].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const arrived = arrivals(list, sessions);
  const oldestFirst = [...list].sort((a, b) => (arrived.get(a.id) ?? '9999').localeCompare(arrived.get(b.id) ?? '9999') || a.number - b.number);
  return order === 'antiguos' ? oldestFirst : oldestFirst.reverse();
}

/** The document kind the form picks: a Spanish DNI or NIE, or another one (ForeignId.type). */
export type IdKind = 'dni' | ForeignId['type'];

/** The document the form describes, if it is not a DNI or NIE; its kind and country stay while the number is missing. */
const foreignOf = (kind: IdKind, country: string): ForeignId | undefined => (kind === 'dni' ? undefined : { type: kind, country });

/** What is wrong with a document as typed: its number when there is one, else its kind and country. */
const documentProblem = (number: string, kind: IdKind, country: string): string | null => {
  const foreignId = foreignOf(kind, country);
  if (number.trim()) return idProblem(number, foreignId);
  return foreignId ? foreignIdProblem(foreignId) : null;
};

/** The patient form as she types it. */
export interface PatientDraft {
  name: string;
  /** The document's number: a DNI or NIE, or the one `idKind` names, issued by `idCountry`. */
  dni: string;
  idKind: IdKind;
  idCountry: string;
  phone: string;
  email: string;
  meetLink: string;
  address: string;
  postalCode: string;
  city: string;
  province: string;
  price: string;
  modality: Modality | null;
  defaultPayment: PaymentMethod | null;
  minor: boolean;
  tutorName: string;
  tutorDni: string;
  tutorIdKind: IdKind;
  tutorIdCountry: string;
  tutorPhone: string;
  tutorEmail: string;
  tutorAddress: string;
  tutorPostalCode: string;
  tutorCity: string;
  tutorProvince: string;
  /** Primera sesión: '' or her day; an older import's month ('YYYY-MM') stays as it is until she picks a day. */
  since: string;
}

export const emptyDraft: PatientDraft = {
  name: '', dni: '', idKind: 'dni', idCountry: '', phone: '', email: '', meetLink: '', address: '', postalCode: '', city: '', province: '', price: '', modality: null, defaultPayment: null, since: '',
  minor: false, tutorName: '', tutorDni: '', tutorIdKind: 'dni', tutorIdCountry: '', tutorPhone: '', tutorEmail: '', tutorAddress: '', tutorPostalCode: '', tutorCity: '', tutorProvince: '',
};

/** Her usual price for a modality as the field shows it; with none picked, the one both share. Empty while she has none set. */
function usualPrice(prices: Settings['prices'], modality: Modality | null): string {
  const cents = modality ? prices[modality] : prices.online === prices.inPerson ? prices.online : NaN;
  return Number.isNaN(cents) ? '' : eurosField(cents);
}

/** Nuevo paciente's form: her usual price already in when it does not depend on the modality, and her usual payment method. */
export const newPatientDraft = (prices: Settings['prices'], defaultPayment: PaymentMethod | null): PatientDraft => ({ ...emptyDraft, price: usualPrice(prices, null), defaultPayment });

/** The form with a modality picked: the price follows her usual price for it, unless she typed one of her own. */
export function withModality(draft: PatientDraft, modality: Modality, prices: Settings['prices']): PatientDraft {
  const own = draft.price.trim() !== '' && draft.price !== usualPrice(prices, draft.modality);
  return { ...draft, modality, price: own ? draft.price : usualPrice(prices, modality) || draft.price };
}

export const draftOf = (p: Patient): PatientDraft => ({
  name: p.name,
  dni: p.dni ?? '',
  idKind: p.foreignId?.type ?? 'dni',
  idCountry: p.foreignId?.country ?? '',
  phone: p.phone ?? '',
  email: p.email ?? '',
  meetLink: p.meetLink ?? '',
  address: p.address ?? '',
  postalCode: p.postalCode ?? '',
  city: p.city ?? '',
  province: p.province ?? '',
  price: eurosField(p.priceCents),
  modality: p.modality,
  defaultPayment: p.defaultPayment,
  minor: !!p.tutor,
  tutorName: p.tutor?.name ?? '',
  tutorDni: p.tutor?.dni ?? '',
  tutorIdKind: p.tutor?.foreignId?.type ?? 'dni',
  tutorIdCountry: p.tutor?.foreignId?.country ?? '',
  tutorPhone: p.tutor?.phone ?? '',
  tutorEmail: p.tutor?.email ?? '',
  tutorAddress: p.tutor?.address ?? '',
  tutorPostalCode: p.tutor?.postalCode ?? '',
  tutorCity: p.tutor?.city ?? '',
  tutorProvince: p.tutor?.province ?? '',
  since: p.since ?? '',
});

export type DraftErrors = Partial<Record<'name' | 'dni' | 'price' | 'modality' | 'since' | 'meetLink' | 'tutorName' | 'tutorDni', string>>;

/**
 * What stops the form from saving. A document's number may be left empty (it shows as "Falta DNI" or "Falta el
 * documento"), never wrong; another document's kind and country are checked even while its number is missing. Primera
 * sesión may be empty; a day must be a real one from 1900 (the calendar's FIRST_YEAR), not after `today`.
 */
export function draftErrors(d: PatientDraft, today: IsoDate = todayIso()): DraftErrors {
  const errors: DraftErrors = {};
  if (!d.name.trim()) errors.name = 'Escribe el nombre';
  const id = documentProblem(d.dni, d.idKind, d.idCountry);
  if (id) errors.dni = id;
  const cents = parseEuros(d.price);
  if (cents === null) errors.price = 'Importe no válido';
  else if (cents > maxPriceCents) errors.price = tooHighText;
  if (!d.modality) errors.modality = 'Elige la modalidad';
  if (d.since && !isMonthOnly(d.since)) {
    if (!isShownDay(d.since)) errors.since = 'Fecha no válida';
    else if (d.since > today) errors.since = 'No puede ser una fecha futura';
  }
  if (d.meetLink.trim() && !meetUrl(d.meetLink)) errors.meetLink = 'Pega el enlace entero, como https://meet.google.com/abc-defg-hij';
  if (d.minor && !d.tutorName.trim()) errors.tutorName = 'Escribe quién recibe la factura';
  const tutorId = d.minor && documentProblem(d.tutorDni, d.tutorIdKind, d.tutorIdCountry);
  if (tutorId) errors.tutorDni = tutorId;
  return errors;
}

/** The patient with the form applied; call only when draftErrors is empty. */
export function applyDraft(d: PatientDraft, base: Patient): Patient {
  const text = (value: string) => value.trim() || undefined;
  const foreignId = foreignOf(d.idKind, d.idCountry);
  const tutorForeignId = foreignOf(d.tutorIdKind, d.tutorIdCountry);
  return {
    ...base,
    name: d.name.trim().replace(/\s+/g, ' '),
    dni: d.dni.trim() ? normalizeId(d.dni, foreignId) : null,
    foreignId,
    phone: text(d.phone),
    email: text(d.email),
    meetLink: meetUrl(d.meetLink) ?? undefined,
    address: text(d.address),
    postalCode: text(d.postalCode),
    city: text(d.city),
    province: text(d.province),
    priceCents: parseEuros(d.price)!,
    modality: d.modality!,
    defaultPayment: d.defaultPayment,
    since: d.since || null,
    tutor: d.minor
      ? {
          ...base.tutor,
          name: d.tutorName.trim(),
          dni: d.tutorDni.trim() ? normalizeId(d.tutorDni, tutorForeignId) : null,
          foreignId: tutorForeignId,
          phone: text(d.tutorPhone),
          email: text(d.tutorEmail),
          address: text(d.tutorAddress),
          postalCode: text(d.tutorPostalCode),
          city: text(d.tutorCity),
          province: text(d.tutorProvince),
        }
      : undefined,
  };
}

/** "Se elimina Ana", "Se eliminan Ana y 3 sesiones", "Se eliminan Ana, 3 sesiones y 1 documento". */
export function removalText(name: string, sessions: number, documents: number): string {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const parts = [name, ...(sessions > 0 ? [plural(sessions, 'sesión', 'sesiones')] : []), ...(documents > 0 ? [plural(documents, 'documento', 'documentos')] : [])];
  const list = parts.length === 1 ? name : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`;
  return `Se elimina${parts.length > 1 ? 'n' : ''} ${list}`;
}
