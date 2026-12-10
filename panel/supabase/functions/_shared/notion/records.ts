// Notion rows ↔ the panel's patients and sessions, through the mapping she confirmed.
// Property values: https://developers.notion.com/reference/page-property-values

import { type NotionColumn, type NotionMapping, type PatientStatus, type PaymentChoice, readOnlyColumnTypes } from '../contract.ts';
import { digest } from '../digest.ts';
import { localParts } from '../time.ts';
import type { NotionPage, NotionPropertyValue } from './api.ts';

export type Modality = 'online' | 'inPerson';

/** The fields of the panel's Patient (panel/src/domain/types.ts) the connector reads and writes. */
export interface PatientData {
  id: string;
  number: number;
  name: string;
  status: PatientStatus;
  dni: string | null;
  modality: Modality;
  priceCents: number;
  defaultPayment: string | null;
  /** The first session's day, 'YYYY-MM-DD', or only its month, 'YYYY-MM', as imports before 2026-12 kept it. */
  since: string | null;
  phone?: string;
  address?: string;
  archived?: boolean;
  notionPageId?: string;
}

/** The fields of the panel's Session the connector reads and writes. */
export interface SessionData {
  id: string;
  patientId: string;
  /** 'report' for an informe (Session.kind in the panel); absent for a session. */
  kind?: 'session' | 'report';
  date: string;
  time: string;
  modality: Modality;
  priceCents: number;
  status: 'done' | 'upcoming' | 'noShow';
  payment: string | null;
  source: string;
  note?: string;
  noShowBillable?: boolean;
  notionPageId?: string;
  /** Invoiced in her previous system (Session.billedOutside in the panel). */
  billedOutside?: boolean;
}

/** Accents and case set aside, for matching her words ("Presencial", "NO ACUDE"). */
export const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const valueOf = (page: NotionPage, column: NotionColumn | undefined): NotionPropertyValue | undefined =>
  column ? Object.values(page.properties).find((p) => p.id === column.id) : undefined;

type Rich = { plain_text?: string }[];

/** A property as plain text, whatever its type. */
export function plain(value: NotionPropertyValue | undefined): string {
  if (!value) return '';
  const v = value[value.type] as unknown;
  switch (value.type) {
    case 'title':
    case 'rich_text':
      return ((v as Rich) ?? []).map((t) => t.plain_text ?? '').join('').trim();
    case 'select':
    case 'status':
      return ((v as { name?: string } | null)?.name ?? '').trim();
    case 'phone_number':
    case 'email':
    case 'url':
      return ((v as string | null) ?? '').trim();
    case 'number':
      return v == null ? '' : String(v);
    case 'unique_id':
      return (v as { number?: number | null })?.number == null ? '' : String((v as { number: number }).number);
    case 'formula': {
      const f = v as { type: string; string?: string | null; number?: number | null };
      return f.type === 'string' ? (f.string ?? '').trim() : f.type === 'number' && f.number != null ? String(f.number) : '';
    }
    case 'checkbox':
      return v ? 'true' : '';
    default:
      return '';
  }
}

export function numberOf(value: NotionPropertyValue | undefined): number | null {
  if (!value) return null;
  const v = value[value.type] as unknown;
  if (value.type === 'number') return typeof v === 'number' ? v : null;
  if (value.type === 'unique_id') return (v as { number?: number | null })?.number ?? null;
  if (value.type === 'formula') return (v as { number?: number | null })?.number ?? null;
  return null;
}

export const dateOf = (value: NotionPropertyValue | undefined): string | null =>
  value?.type === 'date' ? ((value.date as { start?: string } | null)?.start ?? null) : null;

/** A date property's day on her clock (`moment`), or null when it holds none. */
export const localDateOf = (value: NotionPropertyValue | undefined, timeZone: string): string | null => {
  const start = dateOf(value);
  return start ? moment(start, timeZone).date : null;
};

export const relationOf = (value: NotionPropertyValue | undefined): string[] =>
  value?.type === 'relation' ? ((value.relation as { id: string }[]) ?? []).map((r) => r.id) : [];

/** A Notion date on her clock: with an offset it is an instant; without one it is already local. */
export function moment(start: string, timeZone: string): { date: string; time: string } {
  if (!start.includes('T')) return { date: start.slice(0, 10), time: '' };
  if (/(z|[+-]\d{2}:?\d{2})$/i.test(start)) return localParts(new Date(start), timeZone);
  return { date: start.slice(0, 10), time: start.slice(11, 16) };
}

/**
 * What an informe's row says in her Tipo column. The panel writes informes to her Sesiones database like sessions, so her
 * Notion sums keep matching her invoices; a select column takes it as a new option, as it does a new payment method.
 */
export const REPORT_TEXT = 'Informe';

/** A Tipo that names an informe ("Informe", "Informe psicológico"): the row is an informe, whatever else it says. */
export const reportIn = (text: string): boolean => fold(text).includes('informe');

export function modalityIn(text: string, mapping: NotionMapping): Modality | null {
  const t = fold(text);
  if (!t) return null;
  if (t === fold(mapping.sessions.modalityText.online) || t.includes('online')) return 'online';
  if (t === fold(mapping.sessions.modalityText.inPerson) || t.includes('presencial')) return 'inPerson';
  return null;
}

export function isNoShow(value: NotionPropertyValue | undefined, mapping: NotionMapping): boolean {
  if (!value) return false;
  if (value.type === 'checkbox') return value.checkbox === true;
  const marker = fold(mapping.sessions.noShowText);
  return marker !== '' && fold(plain(value)).includes(marker);
}

// Writing ----------------------------------------------------------------------------------------------------------

/** Rich text in pieces of at most 2,000 characters, Notion's limit per text object. */
const richText = (text: string) =>
  Array.from({ length: Math.ceil(text.length / 2000) }, (_, i) => ({ type: 'text', text: { content: text.slice(i * 2000, (i + 1) * 2000) } }));

function textValue(column: NotionColumn, text: string): unknown {
  switch (column.type) {
    case 'title':
    case 'rich_text':
      return { [column.type]: richText(text) };
    case 'phone_number':
      return { phone_number: text || null };
    case 'select':
    case 'status':
      return { [column.type]: text ? { name: text } : null };
    default:
      return undefined;
  }
}

/** The first of her options that stands for a panel value. */
export const optionFor = <V>(values: Record<string, V>, value: V): string | undefined => Object.entries(values).find(([, v]) => v === value)?.[0];

type Properties = Record<string, unknown>;

function writer(out: Properties) {
  return (column: NotionColumn | undefined, value: unknown) => {
    if (column && value !== undefined && !readOnlyColumnTypes.includes(column.type)) out[column.id] = value;
  };
}

export function patientProperties(patient: PatientData, mapping: NotionMapping): Properties {
  const c = mapping.patients.columns;
  const out: Properties = {};
  const put = writer(out);
  if (c.name) put(c.name, textValue(c.name, patient.name));
  if (c.status) {
    const option = optionFor(mapping.patients.statusValues, patient.status);
    if (option !== undefined) put(c.status, textValue(c.status, option));
  }
  if (c.number?.type === 'number') put(c.number, { number: patient.number });
  // A month alone, as older imports kept it, goes as its first day.
  put(c.since, { date: patient.since ? { start: patient.since.length === 7 ? `${patient.since}-01` : patient.since } : null });
  put(c.price, { number: patient.priceCents / 100 });
  if (c.dni) put(c.dni, textValue(c.dni, patient.dni ?? ''));
  if (c.phone) put(c.phone, textValue(c.phone, patient.phone ?? ''));
  if (c.address) put(c.address, textValue(c.address, patient.address ?? ''));
  return out;
}

/** The Pagado value for a session's payment: the option her mapping reads as it, or else her method's own name, which a
 *  select column takes as a new option (a status column has fixed options, so it is left alone). */
function paymentOption(column: NotionColumn, payment: string | null, mapping: NotionMapping, methods: readonly PaymentChoice[]): string | undefined {
  const mapped = optionFor(mapping.sessions.paymentValues, payment);
  if (mapped !== undefined) return mapped;
  if (payment === null) return '';
  return column.type === 'select' ? methods.find((m) => m.id === payment)?.label : undefined;
}

/** `methods`: her payment methods (settings.paymentMethods), for a payment her Pagado has no option for yet. */
export function sessionProperties(session: SessionData, patientPageId: string | null, mapping: NotionMapping, methods: readonly PaymentChoice[]): Properties {
  const c = mapping.sessions.columns;
  const m = mapping.sessions;
  const out: Properties = {};
  const put = writer(out);
  if (c.modality) put(c.modality, textValue(c.modality, session.kind === 'report' ? REPORT_TEXT : m.modalityText[session.modality]));
  put(c.date, { date: m.withTime && session.time ? { start: `${session.date}T${session.time}:00`, time_zone: mapping.timeZone } : { start: session.date } });
  if (patientPageId) put(c.patient, { relation: [{ id: patientPageId }] });
  put(c.price, { number: session.priceCents / 100 });
  if (c.payment) {
    const option = paymentOption(c.payment, session.payment, mapping, methods);
    if (option !== undefined) put(c.payment, textValue(c.payment, option));
  }
  if (c.note) put(c.note, textValue(c.note, session.note ?? ''));
  if (c.noShow) {
    const noShow = session.status === 'noShow';
    put(c.noShow, c.noShow.type === 'checkbox' ? { checkbox: noShow } : textValue(c.noShow, noShow ? m.noShowText : ''));
  }
  return out;
}

/** A fingerprint per property: later writes send only the properties whose value changed, so a column she edits in
 *  Notion is left alone until the panel changes that same field. */
export async function propertyHashes(properties: Properties): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const [id, value] of Object.entries(properties)) out[id] = await digest(JSON.stringify(value));
  return out;
}
