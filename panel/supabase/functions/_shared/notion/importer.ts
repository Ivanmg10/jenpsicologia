// The one-time import: her Pacientes and Sesiones Mensuales rows become panel records, each linked to its page so a
// second run never doubles one. Rows the panel cannot take yet are listed for her to fix in Notion.

import type { ImportReview, ImportResult, NotionMapping, PaymentChoice } from '../contract.ts';
import { localParts } from '../time.ts';
import type { Link } from '../types.ts';
import type { NotionPage } from './api.ts';
import {
  dateOf,
  fold,
  isNoShow,
  localDateOf,
  type Modality,
  modalityIn,
  moment,
  numberOf,
  type PatientData,
  patientProperties,
  plain,
  propertyHashes,
  relationOf,
  reportIn,
  type SessionData,
  sessionProperties,
  valueOf,
} from './records.ts';

export interface ImportSources {
  mapping: NotionMapping;
  patientPages: NotionPage[];
  sessionPages: NotionPage[];
  /** What the panel holds already, and what earlier imports linked. */
  patients: PatientData[];
  sessions: SessionData[];
  links: Link[];
  /** Her default prices (settings.prices), for a patient row without Precio. */
  prices: Record<Modality, number>;
  /** Her informe price (settings.prices.report), for an informe row without Precio; absent when she set none. */
  reportPrice?: number | null;
  /** Her payment methods (settings.paymentMethods), as Panel → Notion will write them. */
  methods: readonly PaymentChoice[];
  /** The last month she invoiced outside the panel (settings.billedOutsideUntil): its sessions and earlier are billed. */
  billedOutsideUntil: string | null;
  now: Date;
}

export interface ImportPlan {
  /** Her mapping with what her rows taught: Tipo wording and whether Fecha holds times. */
  mapping: NotionMapping;
  patients: PatientData[];
  sessions: SessionData[];
  links: Link[];
  result: ImportResult;
}

const hex = (pageId: string) => pageId.replace(/-/g, '');
const cents = (euros: number | null) => (euros === null ? null : Math.round(euros * 100));
const mostCommon = <T>(items: T[]): T | undefined => {
  const counts = new Map<T, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
};
const dmy = (date: string) => date.split('-').reverse().join('/');

interface SessionRow {
  page: NotionPage;
  label: string;
  modalityText: string;
  date: string | null;
  time: string;
  hasTime: boolean;
  patientPages: string[];
  /** Her Tipo names an informe: it imports as one (no time, done, the patient's modality). */
  report: boolean;
  modality: Modality | null;
  priceCents: number | null;
  paymentText: string;
  /** undefined: an option her mapping does not cover. */
  payment: string | null | undefined;
  note: string;
  noShow: boolean;
}

export async function planImport(s: ImportSources): Promise<ImportPlan> {
  const { mapping } = s;
  const pc = mapping.patients.columns;
  const sc = mapping.sessions.columns;
  const today = localParts(s.now, mapping.timeZone).date;
  const review: ImportReview[] = [];
  const links: Link[] = [];
  const linked = new Map(s.links.map((l) => [`${l.entity}/${l.external_id}`, l.entity_id]));
  let duplicates = 0;

  const rows: SessionRow[] = s.sessionPages
    .filter((page) => !page.in_trash)
    .map((page) => {
      const start = dateOf(valueOf(page, sc.date));
      const when = start ? moment(start, mapping.timeZone) : null;
      const modalityText = plain(valueOf(page, sc.modality));
      const paymentText = plain(valueOf(page, sc.payment));
      const report = reportIn(modalityText);
      return {
        page,
        label: [modalityText || 'Sesión', when ? dmy(when.date) : ''].filter(Boolean).join(' · '),
        modalityText,
        date: when?.date ?? null,
        time: when?.time ?? '',
        hasTime: !!start?.includes('T'),
        patientPages: relationOf(valueOf(page, sc.patient)),
        report,
        modality: report ? null : modalityIn(modalityText, mapping),
        priceCents: cents(numberOf(valueOf(page, sc.price))),
        paymentText,
        payment: paymentText === '' ? null : mapping.sessions.paymentValues[paymentText],
        note: plain(valueOf(page, sc.note)),
        noShow: isNoShow(valueOf(page, sc.noShow), mapping),
      };
    });

  // What her rows say a session's Tipo is called, and whether her dates carry times: Panel → Notion writes the same way.
  const learned: NotionMapping = structuredClone(mapping);
  for (const modality of ['online', 'inPerson'] as const) {
    const said = mostCommon(rows.filter((r) => r.modality === modality).map((r) => r.modalityText));
    if (said) learned.sessions.modalityText[modality] = said;
  }
  if (rows.some((r) => r.date)) learned.sessions.withTime = rows.some((r) => r.hasTime);

  // Patients ---------------------------------------------------------------------------------------------------
  const byPage = new Map<string, SessionRow[]>();
  for (const row of rows) for (const page of row.patientPages) byPage.set(page, [...(byPage.get(page) ?? []), row]);
  const pageToPatient = new Map<string, PatientData>();
  const taken = new Set<string>();
  const newPatients: PatientData[] = [];
  const numbers = [...s.patients.map((p) => p.number), ...s.patientPages.map((p) => numberOf(valueOf(p, pc.number)) ?? 0)];
  let nextNumber = Math.max(0, ...numbers.filter(Number.isFinite)) + 1;

  for (const page of s.patientPages.filter((p) => !p.in_trash)) {
    const name = plain(valueOf(page, pc.name));
    if (!name) {
      review.push({ kind: 'patient', title: '', reason: 'noName', url: page.url ?? null });
      continue;
    }
    const dni = plain(valueOf(page, pc.dni)).toUpperCase().replace(/[\s.-]/g, '') || null;
    const linkedId = linked.get(`patient/${page.id}`);
    const same = (p: PatientData) => !taken.has(p.id);
    const match =
      s.patients.find((p) => p.id === linkedId) ??
      s.patients.find((p) => same(p) && p.notionPageId === page.id) ??
      (dni ? s.patients.find((p) => same(p) && p.dni?.toUpperCase().replace(/[\s.-]/g, '') === dni) : undefined) ??
      s.patients.find((p) => same(p) && fold(p.name) === fold(name));
    if (match) {
      taken.add(match.id);
      pageToPatient.set(page.id, match);
      duplicates++;
      if (!linkedId) links.push({ entity: 'patient', entity_id: match.id, external_id: page.id, meta: { hashes: await propertyHashes(patientProperties(match, learned)) } });
      continue;
    }
    const theirs = byPage.get(page.id) ?? [];
    // With no session to tell, a new patient starts online, as one added in the panel does (Pacientes).
    const modality: Modality = mostCommon(theirs.map((r) => r.modality).filter((m): m is Modality => m !== null)) ?? 'online';
    const firstDate = localDateOf(valueOf(page, pc.since), mapping.timeZone) ?? theirs.map((r) => r.date).filter((d): d is string => !!d).sort()[0] ?? null;
    const status = pc.status ? (mapping.patients.statusValues[plain(valueOf(page, pc.status))] ?? 'active') : 'active';
    const phone = plain(valueOf(page, pc.phone));
    const address = plain(valueOf(page, pc.address));
    const patient: PatientData = {
      id: `p-n-${hex(page.id)}`,
      number: numberOf(valueOf(page, pc.number)) ?? nextNumber++,
      name,
      status,
      dni,
      modality,
      priceCents: cents(numberOf(valueOf(page, pc.price))) ?? s.prices[modality],
      defaultPayment: null,
      since: firstDate,
      ...(phone ? { phone } : {}),
      ...(address ? { address } : {}),
      notionPageId: page.id,
    };
    newPatients.push(patient);
    pageToPatient.set(page.id, patient);
    links.push({ entity: 'patient', entity_id: patient.id, external_id: page.id, meta: { hashes: await propertyHashes(patientProperties(patient, learned)) } });
  }

  // Sessions ---------------------------------------------------------------------------------------------------
  const newSessions: SessionData[] = [];
  const takenSessions = new Set<string>();
  for (const row of rows) {
    const flag = (reason: ImportReview['reason']) =>
      review.push({ kind: 'session', title: row.label, reason, url: row.page.url ?? null, ...(reason === 'unknownPayment' ? { payment: row.paymentText } : {}) });
    if (!row.date) { flag('noDate'); continue; }
    if (row.patientPages.length === 0) { flag('noPatient'); continue; }
    const patient = pageToPatient.get(row.patientPages[0]);
    if (!patient) { flag('unknownPatient'); continue; }
    if (!row.modality && !row.report) { flag('unknownModality'); continue; }
    if (row.payment === undefined) { flag('unknownPayment'); continue; }
    const patientPage = row.patientPages[0];
    const linkedId = linked.get(`session/${row.page.id}`);
    const free = (x: SessionData) => !takenSessions.has(x.id);
    const match =
      s.sessions.find((x) => x.id === linkedId) ??
      s.sessions.find((x) => free(x) && x.notionPageId === row.page.id) ??
      s.sessions.find(
        (x) => free(x) && (x.kind === 'report') === row.report && x.patientId === patient.id && x.date === row.date && (!row.time || !x.time || x.time === row.time),
      );
    if (match) {
      takenSessions.add(match.id);
      duplicates++;
      if (!linkedId) links.push({ entity: 'session', entity_id: match.id, external_id: row.page.id, meta: { hashes: await propertyHashes(sessionProperties(match, patientPage, learned, s.methods)) } });
      continue;
    }
    // An informe was delivered on its day: done, with no time, the patient's modality (never printed) and, without a Precio,
    // her informe price (else the patient's session price), for her to correct in the panel.
    const session: SessionData = {
      id: `s-n-${hex(row.page.id)}`,
      patientId: patient.id,
      ...(row.report ? { kind: 'report' as const } : {}),
      date: row.date,
      time: row.report ? '' : row.time,
      modality: row.modality ?? patient.modality,
      priceCents: row.priceCents ?? (row.report && s.reportPrice != null ? s.reportPrice : patient.priceCents),
      status: row.report ? 'done' : row.noShow ? 'noShow' : row.date < today ? 'done' : 'upcoming',
      payment: row.payment,
      source: 'notion',
      ...(row.note ? { note: row.note } : {}),
      // A no-show she charged was billed.
      ...(!row.report && row.noShow && row.payment ? { noShowBillable: true } : {}),
      // Her old system invoiced it: the panel never bills it again.
      ...(s.billedOutsideUntil && row.date.slice(0, 7) <= s.billedOutsideUntil ? { billedOutside: true } : {}),
      notionPageId: row.page.id,
    };
    newSessions.push(session);
    links.push({ entity: 'session', entity_id: session.id, external_id: row.page.id, meta: { hashes: await propertyHashes(sessionProperties(session, patientPage, learned, s.methods)) } });
  }

  return {
    mapping: learned,
    patients: newPatients,
    sessions: newSessions,
    links,
    result: { patients: newPatients.length, sessions: newSessions.length, duplicates, review },
  };
}
