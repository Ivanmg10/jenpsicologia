import type { IsoDate, Month, Patient, Session } from './types';

/**
 * A new informe for a patient: delivered, so done from the start, with no time; it keeps the patient's modality only for
 * the type (nothing prints it). The same record whether she adds it from Nueva sesión, the patient file or Cerrar el mes.
 */
export const newReport = (id: string, patient: Pick<Patient, 'id' | 'modality'>, date: IsoDate, priceCents: number, note = ''): Session => ({
  id,
  patientId: patient.id,
  kind: 'report',
  date,
  time: '',
  modality: patient.modality,
  priceCents,
  status: 'done',
  payment: null,
  source: 'panel',
  ...(note.trim() ? { note: note.trim() } : {}),
});

export const inMonth = (date: IsoDate, month: Month): boolean => date.slice(0, 7) === month;

/** A month alone ('YYYY-MM'), as imports before 2026-12 kept Patient.since. */
export const isMonthOnly = (since: string): boolean => /^\d{4}-\d{2}$/.test(since);

/** Patient.since as a day: a month alone reads as its first day. */
export const sinceDay = (since: Patient['since']): IsoDate | null => (since && isMonthOnly(since) ? `${since}-01` : since);

/** An informe she wrote for the patient (Session.kind): billed like a session, never an appointment. */
export const isReport = (session: Pick<Session, 'kind'>): boolean => session.kind === 'report';

/**
 * Charging a no-show (she was not told in time) or not, as Cerrar el mes and the session sheet both switch it: one she
 * no longer charges keeps no payment.
 */
export const chargeNoShow = (on: boolean): Partial<Session> => (on ? { noShowBillable: true } : { noShowBillable: false, payment: null });

/** Held, still to come, or a no-show she chose to bill. */
export const isBillable = (session: Session): boolean => session.status !== 'noShow' || session.noShowBillable === true;

/** Invoiced already in her previous system: marked so by the import, or in a month on or before `until`. */
export const billedOutside = (session: Session, until: Month | null | undefined): boolean =>
  session.billedOutside === true || (!!until && session.date.slice(0, 7) <= until);

/** A session the panel's invoices have to bill: billable, and not billed before the panel. */
export const toInvoice = (session: Session, until: Month | null | undefined): boolean => isBillable(session) && !billedOutside(session, until);
