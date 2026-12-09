import { describe, expect, it } from 'vitest';
import { builtInPaymentMethods } from '../contract.ts';
import * as n from '../fixtures/notion.ts';
import type { Link } from '../types.ts';
import type { NotionPage } from './api.ts';
import { planImport } from './importer.ts';
import type { PatientData, SessionData } from './records.ts';

const base = {
  mapping: n.mapping,
  patientPages: n.patientPages as unknown as NotionPage[],
  sessionPages: n.sessionPages as unknown as NotionPage[],
  patients: [] as PatientData[],
  sessions: [] as SessionData[],
  links: [] as Link[],
  prices: { online: 5500, inPerson: 4500 },
  methods: builtInPaymentMethods,
  billedOutsideUntil: null,
  now: new Date('2026-11-24T09:00:00Z'),
};

describe('Notion import', () => {
  it('imports her patients and sessions and lists the rows it cannot take', async () => {
    const plan = await planImport(base);
    expect(plan.result).toMatchObject({ patients: 3, sessions: 4, duplicates: 0 });
    expect(plan.result.review.map((r) => [r.kind, r.reason, r.title])).toEqual([
      ['patient', 'noName', ''],
      ['session', 'unknownPayment', 'Cita presencial · 14/10/2026'],
      ['session', 'unknownModality', 'Llamada · 15/10/2026'],
      ['session', 'noDate', 'Cita online'],
      ['session', 'noPatient', 'Cita online · 20/10/2026'],
      ['session', 'unknownPatient', 'Cita online · 21/10/2026'],
    ]);
    expect(plan.result.review.every((r) => r.url?.startsWith('https://www.notion.so/'))).toBe(true);
    // Her mapping has no method for Tarjeta: the row says which, so she can add it in Ajustes > Cobros.
    expect(plan.result.review.filter((r) => r.payment !== undefined).map((r) => [r.reason, r.payment])).toEqual([['unknownPayment', 'Tarjeta']]);
  });

  it('maps each column the way she confirmed', async () => {
    const { patients, sessions } = await planImport(base);
    const [lucia, pablo, marta] = patients;
    expect(lucia).toEqual({
      id: `p-n-${n.page(1).replace(/-/g, '')}`, number: 1, name: 'Lucía Fernández Ortega', status: 'active', dni: '11111111H', modality: 'online', priceCents: 6000,
      defaultPayment: null, since: '2025-03-04', phone: '600 000 001', address: 'Calle Inventada 1, Murcia', notionPageId: n.page(1),
    });
    // Primera sesión keeps its day; without one, his first session's day.
    expect([pablo.modality, pablo.since, marta.status, marta.priceCents, marta.since]).toEqual(['inPerson', '2026-10-07', 'ended', 5500, '2026-01-10']);
    expect(sessions.map((s) => [s.date, s.time, s.modality, s.status, s.payment, s.priceCents, s.note])).toEqual([
      ['2026-10-05', '10:00', 'online', 'done', 'transfer', 6000, 'Pide informe'],
      ['2026-10-07', '17:00', 'inPerson', 'done', 'cash', 5000, undefined],
      ['2026-10-12', '10:00', 'online', 'noShow', null, 6000, undefined],
      ['2026-12-01', '10:00', 'online', 'upcoming', null, 6000, undefined],
    ]);
    expect(sessions.every((s) => s.source === 'notion' && s.patientId.startsWith('p-n-'))).toBe(true);
  });

  it('reads a Primera sesión with a time as the day on her clock', async () => {
    const late = n.patientPage(1, { name: 'Lucía Fernández Ortega', numero: 1, fecha: '2025-03-31T23:30:00.000Z' });
    const [lucia] = (await planImport({ ...base, patientPages: [late] as unknown as NotionPage[], sessionPages: [] })).patients;
    expect(lucia.since).toBe('2025-04-01');
  });

  it('brings an Estado option she mapped to Seguimiento in as follow-up', async () => {
    const mapping = { ...n.mapping, patients: { ...n.mapping.patients, statusValues: { Activo: 'active' as const, 'Fin tratamiento': 'followUp' as const } } };
    const [lucia, , marta] = (await planImport({ ...base, mapping })).patients;
    expect([lucia.status, marta.status]).toEqual(['active', 'followUp']);
  });

  it('marks the sessions of the months she invoiced outside the panel, and only those', async () => {
    const { sessions } = await planImport({ ...base, billedOutsideUntil: '2026-10' });
    expect(sessions.map((s) => [s.date, s.billedOutside ?? false])).toEqual([
      ['2026-10-05', true],
      ['2026-10-07', true],
      ['2026-10-12', true],
      ['2026-12-01', false],
    ]);
    expect((await planImport(base)).sessions.some((s) => s.billedOutside)).toBe(false);
  });

  it('learns her Tipo wording and that her dates carry times', async () => {
    const { mapping } = await planImport(base);
    expect(mapping.sessions.modalityText).toEqual({ online: 'Cita online', inPerson: 'Cita presencial' });
    expect(mapping.sessions.withTime).toBe(true);
  });

  it('imports a payment once its option is mapped to one of her methods', async () => {
    const plan = await planImport({ ...base, mapping: { ...n.mapping, sessions: { ...n.mapping.sessions, paymentValues: { ...n.mapping.sessions.paymentValues, Tarjeta: 'card' } } } });
    expect(plan.result.sessions).toBe(5);
    expect(plan.sessions.find((s) => s.date === '2026-10-14')?.payment).toBe('card');
  });

  it('never doubles a record on a second run', async () => {
    const first = await planImport(base);
    const second = await planImport({ ...base, patients: first.patients, sessions: first.sessions, links: first.links });
    expect(second.result).toMatchObject({ patients: 0, sessions: 0, duplicates: 7 });
    expect(second.links).toEqual([]);
  });

  it('links what she already had in the panel instead of importing it again', async () => {
    const own: PatientData = { id: 'p-mine', number: 12, name: 'lucia fernandez ortega', status: 'active', dni: null, modality: 'online', priceCents: 6000, defaultPayment: null, since: null };
    const ownSession: SessionData = { id: 's-mine', patientId: 'p-mine', date: '2026-10-05', time: '10:00', modality: 'online', priceCents: 6000, status: 'done', payment: null, source: 'panel' };
    const plan = await planImport({ ...base, patients: [own], sessions: [ownSession] });
    expect(plan.result).toMatchObject({ patients: 2, sessions: 3, duplicates: 2 });
    expect(plan.links.filter((l) => l.entity_id.endsWith('mine')).map((l) => [l.entity, l.entity_id, l.external_id])).toEqual([
      ['patient', 'p-mine', n.page(1)],
      ['session', 's-mine', n.page(11)],
    ]);
    expect(plan.sessions.every((s) => s.patientId !== `p-n-${n.page(1).replace(/-/g, '')}`)).toBe(true);
  });

  it('counts a no-show she charged as billable', async () => {
    const pages = [...n.sessionPages, n.sessionPage(20, { tipo: 'Cita online', fecha: '2026-10-26T10:00:00.000+01:00', paciente: [n.page(1)], tratamiento: 'No acude', pagado: 'Bizum' })];
    const plan = await planImport({ ...base, sessionPages: pages as unknown as NotionPage[] });
    expect(plan.sessions.find((s) => s.date === '2026-10-26')).toMatchObject({ status: 'noShow', payment: 'bizum', noShowBillable: true });
  });

  it('imports a row whose Tipo names an informe as an informe, never as an unknown Tipo, and never twice', async () => {
    const informe = n.sessionPage(21, { tipo: 'Informe', fecha: '2026-10-20', paciente: [n.page(1)], precio: 150, pagado: 'Bizum', anotaciones: 'Para el colegio' });
    const pages = [...n.sessionPages, informe] as unknown as NotionPage[];
    const plan = await planImport({ ...base, sessionPages: pages });
    expect(plan.result.review.some((r) => r.title.startsWith('Informe'))).toBe(false);
    expect(plan.sessions.find((s) => s.notionPageId === n.page(21))).toMatchObject({
      kind: 'report', date: '2026-10-20', time: '', modality: 'online', priceCents: 15_000, status: 'done', payment: 'bizum', note: 'Para el colegio',
    });
    // An informe and a session of the same patient on the same day stay two records.
    const sameDay = n.sessionPage(22, { tipo: 'Informe', fecha: '2026-10-05T12:00:00.000+02:00', paciente: [n.page(1)], precio: 150 });
    const both = await planImport({ ...base, sessionPages: [...pages, sameDay] as unknown as NotionPage[] });
    expect(both.sessions.filter((s) => s.date === '2026-10-05').map((s) => s.kind ?? 'session').sort()).toEqual(['report', 'session']);
    expect(both.sessions.find((s) => s.notionPageId === n.page(22))?.time).toBe('');
    const again = await planImport({ ...base, sessionPages: pages, patients: plan.patients, sessions: plan.sessions, links: plan.links });
    expect(again.result).toMatchObject({ patients: 0, sessions: 0 });
  });

  it('prices an informe row without Precio at her informe price, else at the patient\'s session price', async () => {
    const informe = n.sessionPage(23, { tipo: 'Informe', fecha: '2026-10-21', paciente: [n.page(1)] });
    const pages = [...n.sessionPages, informe] as unknown as NotionPage[];
    const withPrice = await planImport({ ...base, sessionPages: pages, reportPrice: 12_000 });
    expect(withPrice.sessions.find((s) => s.notionPageId === n.page(23))).toMatchObject({ kind: 'report', priceCents: 12_000 });
    const without = await planImport({ ...base, sessionPages: pages });
    const patientPrice = without.patients.find((p) => p.notionPageId === n.page(1))?.priceCents;
    expect(without.sessions.find((s) => s.notionPageId === n.page(23))?.priceCents).toBe(patientPrice);
  });

  it('links an informe she has in the panel to its row instead of importing it again, and never to a session', async () => {
    const own: PatientData = { id: 'p-mine', number: 12, name: 'lucia fernandez ortega', status: 'active', dni: null, modality: 'online', priceCents: 6000, defaultPayment: null, since: null };
    const ownInforme: SessionData = { id: 'inf-mine', patientId: 'p-mine', kind: 'report', date: '2026-10-05', time: '', modality: 'online', priceCents: 15_000, status: 'done', payment: null, source: 'panel' };
    const pages = [...n.sessionPages, n.sessionPage(22, { tipo: 'Informe', fecha: '2026-10-05', paciente: [n.page(1)], precio: 150 })] as unknown as NotionPage[];
    const plan = await planImport({ ...base, sessionPages: pages, patients: [own], sessions: [ownInforme] });
    expect(plan.links.filter((l) => l.entity === 'session' && l.entity_id === 'inf-mine').map((l) => l.external_id)).toEqual([n.page(22)]);
    // Her 5 October session is not the informe: it comes in as a session of its own.
    expect(plan.sessions.find((s) => s.notionPageId === n.page(11))).toMatchObject({ patientId: 'p-mine', time: '10:00' });
  });
});
