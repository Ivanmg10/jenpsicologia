import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import * as n from '../fixtures/notion.ts';
import type { NotionPage } from './api.ts';
import { builtInPaymentMethods } from '../contract.ts';
import { dateOf, localDateOf, modalityIn, moment, numberOf, type PatientData, patientProperties, plain, relationOf, reportIn, type SessionData, sessionProperties, valueOf } from './records.ts';

const { mapping } = n;
const pc = mapping.patients.columns;
const sc = mapping.sessions.columns;

/** What Notion would answer for a page after a write: the written values in the response shape. */
function asPage(properties: Record<string, unknown>): NotionPage {
  const out: NotionPage['properties'] = {};
  for (const [id, value] of Object.entries(properties)) {
    const [type, v] = Object.entries(value as Record<string, unknown>)[0];
    const read = type === 'title' || type === 'rich_text' ? (v as { text: { content: string } }[]).map((t) => ({ plain_text: t.text.content })) : v;
    out[id] = { id, type, [type]: read };
  }
  return { id: n.page(1), properties: out };
}

const patient: PatientData = {
  id: 'p1', number: 7, name: 'Lucía Fernández Ortega', status: 'ended', dni: '11111111H', modality: 'online', priceCents: 6050, defaultPayment: null, since: '2025-03', phone: '600 000 001', address: 'Calle Inventada 1',
};
const session: SessionData = { id: 's1', patientId: 'p1', date: '2026-11-25', time: '10:30', modality: 'inPerson', priceCents: 5000, status: 'noShow', payment: 'cash', source: 'panel', note: 'Pide informe' };

describe('Notion values', () => {
  it('reads her columns from a page as the API returns it', () => {
    const page = n.patientPages[0] as unknown as NotionPage;
    expect(plain(valueOf(page, pc.name))).toBe('Lucía Fernández Ortega');
    expect(plain(valueOf(page, pc.status))).toBe('Activo');
    expect(numberOf(valueOf(page, pc.number))).toBe(1);
    expect(dateOf(valueOf(page, pc.since))).toBe('2025-03-04');
    expect(plain(valueOf(page, pc.phone))).toBe('600 000 001');
    expect(relationOf(valueOf(n.sessionPages[0] as unknown as NotionPage, sc.patient))).toEqual([n.page(1)]);
  });

  it('reads a time with an offset on her clock, and a day alone as a day', () => {
    expect(moment('2026-10-05T10:00:00.000+02:00', 'Europe/Madrid')).toEqual({ date: '2026-10-05', time: '10:00' });
    expect(moment('2026-11-30T23:30:00.000Z', 'Europe/Madrid')).toEqual({ date: '2026-12-01', time: '00:30' });
    expect(moment('2026-10-05', 'Europe/Madrid')).toEqual({ date: '2026-10-05', time: '' });
  });

  it("reads a date column's day on her clock", () => {
    const at = (start: string) => ({ id: 'sFec', type: 'date', date: { start, end: null, time_zone: null } });
    expect(localDateOf(at('2025-03-04'), 'Europe/Madrid')).toBe('2025-03-04');
    expect(localDateOf(at('2025-03-31T23:30:00.000Z'), 'Europe/Madrid')).toBe('2025-04-01');
    expect(localDateOf({ id: 'sFec', type: 'date', date: null }, 'Europe/Madrid')).toBeNull();
    expect(localDateOf(undefined, 'Europe/Madrid')).toBeNull();
  });

  it('writes the day of the first session, and a month alone as its first day', () => {
    expect(patientProperties({ ...patient, since: '2025-03-04' }, mapping).sFec).toEqual({ date: { start: '2025-03-04' } });
    expect(patientProperties({ ...patient, since: '2025-03' }, mapping).sFec).toEqual({ date: { start: '2025-03-01' } });
    expect(patientProperties({ ...patient, since: null }, mapping).sFec).toEqual({ date: null });
  });

  it('writes a patient through her columns, by column id', () => {
    expect(patientProperties(patient, mapping)).toEqual({
      title: { title: [{ type: 'text', text: { content: 'Lucía Fernández Ortega' } }] },
      sEst: { select: { name: 'Fin tratamiento' } },
      sNum: { number: 7 },
      sFec: { date: { start: '2025-03-01' } },
      sPre: { number: 60.5 },
      sDni: { rich_text: [{ type: 'text', text: { content: '11111111H' } }] },
      sTel: { phone_number: '600 000 001' },
      sDir: { rich_text: [{ type: 'text', text: { content: 'Calle Inventada 1' } }] },
    });
  });

  it('writes Seguimiento only when one of her options stands for it, and leaves her Estado alone otherwise', () => {
    const followUp = { ...patient, status: 'followUp' as const };
    expect(patientProperties(followUp, mapping)).not.toHaveProperty('sEst');
    const withOption = { ...mapping, patients: { ...mapping.patients, statusValues: { ...mapping.patients.statusValues, Seguimiento: 'followUp' as const } } };
    expect(patientProperties(followUp, withOption).sEst).toEqual({ select: { name: 'Seguimiento' } });
    expect(patientProperties({ ...patient, status: 'active' }, withOption).sEst).toEqual({ select: { name: 'Activo' } });
  });

  it('writes a session with her wording, her clock and the patient relation', () => {
    expect(sessionProperties(session, n.page(1), mapping, builtInPaymentMethods)).toEqual({
      title: { title: [{ type: 'text', text: { content: 'Presencial' } }] },
      tFec: { date: { start: '2026-11-25T10:30:00', time_zone: 'Europe/Madrid' } },
      tPac: { relation: [{ id: n.page(1) }] },
      tPre: { number: 50 },
      tPag: { select: { name: 'Efectivo' } },
      tAno: { rich_text: [{ type: 'text', text: { content: 'Pide informe' } }] },
      tTra: { rich_text: [{ type: 'text', text: { content: 'NO ACUDE' } }] },
    });
    const unpaid = sessionProperties({ ...session, payment: null, status: 'done' }, null, { ...mapping, sessions: { ...mapping.sessions, withTime: false } }, builtInPaymentMethods);
    expect(unpaid).toMatchObject({ tFec: { date: { start: '2026-11-25' } }, tPag: { select: null }, tTra: { rich_text: [] } });
    expect(unpaid.tPac).toBeUndefined();
  });

  it('writes an informe as a row whose Tipo says Informe, on its day, with its price and payment', () => {
    const informe: SessionData = { id: 'inf', patientId: 'p1', kind: 'report', date: '2026-11-20', time: '', modality: 'online', priceCents: 15_000, status: 'done', payment: 'bizum', source: 'panel', note: 'Para el colegio' };
    expect(sessionProperties(informe, n.page(1), mapping, builtInPaymentMethods)).toEqual({
      title: { title: [{ type: 'text', text: { content: 'Informe' } }] },
      tFec: { date: { start: '2026-11-20' } },
      tPac: { relation: [{ id: n.page(1) }] },
      tPre: { number: 150 },
      tPag: { select: { name: 'Bizum' } },
      tAno: { rich_text: [{ type: 'text', text: { content: 'Para el colegio' } }] },
      tTra: { rich_text: [] },
    });
    // A Tipo select column takes it as a new option, as it does a new payment method.
    const select = { ...mapping, sessions: { ...mapping.sessions, columns: { ...mapping.sessions.columns, modality: { id: 'tTip', name: 'Tipo', type: 'select' } } } };
    expect(sessionProperties(informe, null, select, builtInPaymentMethods).tTip).toEqual({ select: { name: 'Informe' } });
  });

  it('reads a Tipo that names an informe as one, before any modality it also names', () => {
    expect(['Informe', 'informe psicológico', 'INFORME online'].map(reportIn)).toEqual([true, true, true]);
    expect(['Cita online', 'Cita presencial', 'Llamada', ''].map(reportIn)).toEqual([false, false, false, false]);
    expect(modalityIn('Cita online', mapping)).toBe('online');
  });

  it('never writes a read-only column', () => {
    const readOnly = { ...mapping, patients: { ...mapping.patients, columns: { ...pc, number: { id: 'sNum', name: 'ID', type: 'unique_id' } } } };
    expect(patientProperties(patient, readOnly).sNum).toBeUndefined();
  });

  it('writes a method her Pagado has no option for by its name from her settings, which a select takes as a new option', () => {
    const hers = [...builtInPaymentMethods, { id: 'paypal', label: 'PayPal', enabled: true }];
    expect(sessionProperties({ ...session, payment: 'card' }, null, mapping, hers).tPag).toEqual({ select: { name: 'Tarjeta' } });
    expect(sessionProperties({ ...session, payment: 'paypal' }, null, mapping, hers).tPag).toEqual({ select: { name: 'PayPal' } });
    // A status column has fixed options, and a method she has since removed has no name to write.
    const status = { ...mapping, sessions: { ...mapping.sessions, columns: { ...mapping.sessions.columns, payment: { id: 'tPag', name: 'Pagado', type: 'status' } } } };
    expect(sessionProperties({ ...session, payment: 'paypal' }, null, status, hers).tPag).toBeUndefined();
    expect(sessionProperties({ ...session, payment: 'gone' }, null, mapping, hers).tPag).toBeUndefined();
  });

  it('splits long notes into the 2,000-character pieces Notion takes', () => {
    const long = sessionProperties({ ...session, note: 'x'.repeat(4500) }, null, mapping, builtInPaymentMethods).tAno as { rich_text: { text: { content: string } }[] };
    expect(long.rich_text.map((t) => t.text.content.length)).toEqual([2000, 2000, 500]);
  });

  it('reads back what it writes for any patient (property)', () => {
    const text = fc.string({ minLength: 1, maxLength: 60 }).map((s) => s.trim()).filter(Boolean);
    fc.assert(
      fc.property(
        fc.record({ name: text, status: fc.constantFrom('active', 'ended'), number: fc.nat(10_000), priceCents: fc.nat(100_000), dni: fc.option(text, { nil: null }), phone: fc.option(text, { nil: undefined }) }),
        (p) => {
          const written: PatientData = { ...patient, ...p, phone: p.phone, since: '2026-02' };
          const page = asPage(patientProperties(written, mapping));
          expect(plain(valueOf(page, pc.name))).toBe(written.name);
          expect(mapping.patients.statusValues[plain(valueOf(page, pc.status))]).toBe(written.status);
          expect(numberOf(valueOf(page, pc.number))).toBe(written.number);
          expect(Math.round(numberOf(valueOf(page, pc.price))! * 100)).toBe(written.priceCents);
          expect(plain(valueOf(page, pc.dni))).toBe(written.dni ?? '');
          expect(plain(valueOf(page, pc.phone))).toBe(written.phone ?? '');
          expect(dateOf(valueOf(page, pc.since))?.slice(0, 7)).toBe('2026-02');
        },
      ),
      { numRuns: 150 },
    );
  });
});
