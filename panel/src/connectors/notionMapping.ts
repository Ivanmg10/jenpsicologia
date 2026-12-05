import {
  type NotionDataSource,
  type NotionMapping,
  type NotionProperty,
  type PatientField,
  type PatientStatus,
  patientColumnTypes,
  requiredPatientFields,
  requiredSessionFields,
  type SessionField,
  sessionColumnTypes,
} from '../../supabase/functions/_shared/contract';
import type { Choice } from '../domain/types';
import { fold } from '../pages/sesiones/schedule';

// The mapping the panel proposes from her databases' columns; she confirms or changes it before importing.

/** Column names that usually hold each field, in the order tried (her own first: context/brief.md). */
const patientNames: Record<PatientField, string[]> = {
  name: ['nombre', 'name', 'paciente'],
  status: ['estado', 'status'],
  number: ['numero', 'n', 'no', 'id'],
  since: ['fecha primera sesion', 'primera sesion', 'fecha primera', 'desde', 'alta'],
  price: ['precio', 'tarifa', 'price'],
  dni: ['dni', 'nif', 'nie', 'documento'],
  phone: ['telefono', 'movil', 'phone'],
  address: ['direccion', 'domicilio', 'address'],
};
const sessionNames: Record<SessionField, string[]> = {
  modality: ['tipo', 'modalidad'],
  date: ['fecha', 'dia', 'date'],
  patient: ['pacientes', 'paciente'],
  price: ['precio', 'importe'],
  payment: ['pagado', 'pago', 'forma de pago', 'cobro'],
  note: ['anotaciones', 'notas', 'nota', 'observaciones'],
  noShow: ['tratamiento', 'no acude', 'asistencia'],
};

const key = (text: string) => fold(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Columns a field can read from, in the source's order. */
export const columnsFor = (source: NotionDataSource | undefined, types: string[]): NotionProperty[] => (source?.properties ?? []).filter((p) => types.includes(p.type));

function pick(source: NotionDataSource | undefined, types: string[], names: string[], taken: Set<string>): NotionProperty | undefined {
  const free = columnsFor(source, types).filter((p) => !taken.has(p.id));
  for (const name of names) {
    const exact = free.find((p) => key(p.name) === name);
    if (exact) return exact;
  }
  for (const name of names) {
    const near = free.find((p) => key(p.name).startsWith(name));
    if (near) return near;
  }
  return undefined;
}

export function pickSources(sources: NotionDataSource[]): { patients: NotionDataSource | undefined; sessions: NotionDataSource | undefined } {
  const named = (word: string) => sources.find((s) => key(s.title).includes(word));
  return { patients: named('paciente'), sessions: named('sesion') };
}

function columns<F extends string>(source: NotionDataSource | undefined, types: Record<F, string[]>, names: Record<F, string[]>) {
  const taken = new Set<string>();
  const out: Partial<Record<F, { id: string; name: string; type: string }>> = {};
  for (const field of Object.keys(names) as F[]) {
    // The title column is the record's name: a field naming it falls back to it when no column is called that way.
    const found = pick(source, types[field], names[field], taken) ?? (types[field].includes('title') ? columnsFor(source, ['title']).find((p) => !taken.has(p.id)) : undefined);
    if (found) {
      taken.add(found.id);
      out[field] = { id: found.id, name: found.name, type: found.type };
    }
  }
  return out;
}

const followUp = /seguim|revision|control|follow/;
const ended = /fin|alta|termin|baja|inactiv|cerrad/;
/** What an Estado option of hers most likely means: Seguimiento before the words of an ended treatment ("seguimiento tras el alta"). */
const statusOf = (option: string): PatientStatus => (followUp.test(fold(option)) ? 'followUp' : ended.test(fold(option)) ? 'ended' : 'active');
const unpaid = /^(no|pendiente|sin pagar|debe)$/;

const options = (source: NotionDataSource | undefined, id: string | undefined): string[] => source?.properties.find((p) => p.id === id)?.options ?? [];

/** The one of her payment methods a Pagado option names, by its name. */
export const methodFor = (option: string, payments: readonly Choice[]): Choice | undefined => payments.find((m) => fold(m.label) === fold(option));

/** `known` plus every Pagado option it leaves open that names one of her methods, or says unpaid. */
function matchPayments(optionNames: string[], payments: readonly Choice[], known: Record<string, string | null>): Record<string, string | null> {
  const values = { ...known };
  for (const option of optionNames) {
    if (option in values) continue;
    const method = methodFor(option, payments);
    if (method) values[option] = method.id;
    else if (unpaid.test(fold(option))) values[option] = null;
  }
  return values;
}

/** Pagado options of her sessions database. */
export const paymentOptions = (mapping: NotionMapping, sources: NotionDataSource[]): string[] =>
  options(sources.find((s) => s.id === mapping.sessions.dataSourceId), mapping.sessions.columns.payment?.id);

/** Her saved mapping, with the options it left for review that now name one of her methods (one she added in Cobros). */
export const withNewMethods = (mapping: NotionMapping, sources: NotionDataSource[], payments: readonly Choice[]): NotionMapping => ({
  ...mapping,
  sessions: { ...mapping.sessions, paymentValues: matchPayments(paymentOptions(mapping, sources), payments, mapping.sessions.paymentValues) },
});

/** `payments`: her payment methods (settings.paymentMethods, the built-ins until she edits them). */
export function proposeMapping(patients: NotionDataSource | undefined, sessions: NotionDataSource | undefined, payments: readonly Choice[], timeZone: string): NotionMapping {
  const pc = columns(patients, patientColumnTypes, patientNames);
  const sc = columns(sessions, sessionColumnTypes, sessionNames);
  const statusValues = Object.fromEntries(options(patients, pc.status?.id).map((o) => [o, statusOf(o)] as const));
  const paymentValues = matchPayments(options(sessions, sc.payment?.id), payments, {});
  const modalityOptions = options(sessions, sc.modality?.id);
  const noShowOption = options(sessions, sc.noShow?.id).find((o) => fold(o).includes('no acude'));
  return {
    timeZone,
    patients: { dataSourceId: patients?.id ?? '', columns: pc, statusValues },
    sessions: {
      dataSourceId: sessions?.id ?? '',
      columns: sc,
      paymentValues,
      // Her rows tell the server how she writes these; until it reads them, the panel's own words.
      modalityText: {
        online: modalityOptions.find((o) => fold(o).includes('online')) ?? 'Online',
        inPerson: modalityOptions.find((o) => fold(o).includes('presencial')) ?? 'Presencial',
      },
      // Her word for a no-show (context/brief.md).
      noShowText: noShowOption ?? 'NO ACUDE',
      withTime: true,
    },
  };
}

/** Fields the import cannot go without that have no column yet. */
export function missingFields(mapping: NotionMapping): { patients: PatientField[]; sessions: SessionField[] } {
  return {
    patients: requiredPatientFields.filter((f) => !mapping.patients.columns[f]),
    sessions: requiredSessionFields.filter((f) => !mapping.sessions.columns[f]),
  };
}
