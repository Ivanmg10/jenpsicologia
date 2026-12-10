import { describe, expect, it } from 'vitest';
import { novemberSessions, octoberSessions, sampleClinicSessions, samplePatients, sampleSettings } from '../sample';
import data from '../sample/sample-data.json';
import { amountDue, herClinicLines } from './clinic';
import { buildClinicInvoice, buildMonthInvoices, lastDayOfMonth, type InvoiceRun } from './invoices';
import { advanceNumbering } from './numbering';
import { templatePresets } from './template';
import type { Clinic, Invoice, Patient, Session } from './types';

/** A valid DNI made up for a patient the design data leaves without one. */
const madeUpDni = (n: number) => {
  const digits = String(10_000_000 + n);
  return digits + 'TRWAGMYFPDXBNJZSQVHLCKE'[Number(digits) % 23];
};
// Clara and Raúl have no DNI in the design data: she fills them in before closing the month.
const completed: Patient[] = samplePatients.map((p) => (p.dni || p.tutor ? p : { ...p, dni: madeUpDni(p.number) }));

function invoicesOf(run: InvoiceRun): Invoice[] {
  if (run.status === 'blocked') throw new Error(`blocked: ${JSON.stringify(run.blocking)}`);
  return run.invoices;
}

const nameOf = (patientId: string | null) => samplePatients.find((p) => p.id === patientId)?.name;
const summary = (invoice: Invoice) => ({
  number: invoice.number,
  date: invoice.date,
  patient: nameOf(invoice.patientId),
  sessions: invoice.lines.length,
  euros: invoice.totalCents / 100,
});
const isoDate = (date: string) => date.split('/').reverse().join('-');
const total = (invoices: Invoice[]) => invoices.reduce((sum, invoice) => sum + invoice.totalCents, 0);

describe('buildMonthInvoices on the design data', () => {
  it('issues November as 11 invoices, 2026-108 to 2026-118, for 2.105 €', () => {
    const invoices = invoicesOf(buildMonthInvoices(completed, novemberSessions, '2026-11', sampleSettings, '2026-11-30'));
    expect(invoices).toHaveLength(11);
    expect(invoices[0].number).toBe('2026-108');
    expect(invoices.at(-1)?.number).toBe('2026-118');
    expect(total(invoices)).toBe(210_500);
    expect(invoices.map((i) => ({ ...summary(i), billTo: i.billTo.name }))).toEqual(
      data.facturasNoviembre.map((f) => ({
        number: f.numero,
        date: isoDate(f.fecha),
        patient: f.paciente,
        sessions: f.sesiones,
        euros: f.importe,
        billTo: f.facturarA.split(' · DNI ')[0],
      })),
    );
  });

  it('replays October as 10 invoices, 2026-098 to 2026-107, for 1.820 €', () => {
    const [year, sequence] = data.facturasOctubre[0].numero.split('-').map(Number);
    const beforeOctober = { ...sampleSettings, numbering: { ...sampleSettings.numbering, last: { year, sequence: sequence - 1 } } };
    const invoices = invoicesOf(buildMonthInvoices(completed, octoberSessions, '2026-10', beforeOctober, '2026-10-31'));
    expect(invoices).toHaveLength(10);
    expect(total(invoices)).toBe(182_000);
    expect(invoices.map(summary)).toEqual(
      data.facturasOctubre.map((f) => ({ number: f.numero, date: isoDate(f.fecha), patient: f.paciente, sessions: f.sesiones, euros: f.importe })),
    );
  });

  it('issues nothing while a billed person has no DNI, and says who', () => {
    const run = buildMonthInvoices(samplePatients, novemberSessions, '2026-11', sampleSettings, '2026-11-30');
    expect(run.status).toBe('blocked');
    if (run.status !== 'blocked') return;
    expect(run.blocking).toEqual([
      { kind: 'missingTaxId', patientId: 'clara', billTo: 'Clara Iglesias Prieto' },
      { kind: 'missingTaxId', patientId: 'raul', billTo: 'Raúl Herrero Marín' },
    ]);
    expect(run.drafts).toHaveLength(11);
    expect(run.drafts.reduce((sum, d) => sum + d.totalCents, 0)).toBe(210_500);
    expect(run).not.toHaveProperty('invoices');
  });

  it('issues nothing while the person billed has no address, and says who (RD 1619/2012 art. 6.1.e)', () => {
    const housed = completed.map((p) => ({ ...p, address: 'Calle Inventada, 1', ...(p.tutor && { tutor: { ...p.tutor, address: 'Calle Inventada, 2' } }) }));
    const without = housed.map((p) => (p.id === 'lucia' ? { ...p, address: ' ' } : p.id === 'daniel' ? { ...p, tutor: { ...p.tutor!, address: undefined } } : p));
    const run = buildMonthInvoices(without, novemberSessions, '2026-11', sampleSettings, '2026-11-30');
    expect(run.status).toBe('blocked');
    if (run.status !== 'blocked') return;
    expect(run.blocking).toEqual([
      { kind: 'missingAddress', patientId: 'lucia', billTo: 'Lucía Fernández Ortega' },
      { kind: 'missingAddress', patientId: 'daniel', billTo: 'Ana Lozano Prats' },
    ]);
    expect(buildMonthInvoices(housed, novemberSessions, '2026-11', sampleSettings, '2026-11-30').status).toBe('ready');
  });

  it('warns about unpaid and not-yet-held sessions without blocking', () => {
    const run = buildMonthInvoices(completed, novemberSessions, '2026-11', sampleSettings, '2026-11-30');
    expect(run.status).toBe('ready');
    expect(run.warnings).toContainEqual({ kind: 'unpaid', patientId: 'andres', sessionIds: ['2026-11-10T16:00', '2026-11-17T16:00', '2026-11-24T16:00'] });
    expect(run.warnings).toContainEqual({ kind: 'notHeld', patientId: 'raul', sessionIds: ['2026-11-23T19:00', '2026-11-30T19:00'] });
    expect(run.warnings.filter((w) => w.kind === 'invalidTaxId')).toEqual([]);
  });

  it('bills a foreign document as it is, and warns only about one that is wrong', () => {
    const lucia = completed.find((p) => p.id === 'lucia')!;
    const withPassport = completed.map((p) => (p.id === 'lucia' ? { ...p, dni: 'AB1234567', foreignId: { type: '03' as const, country: 'FR' } } : p));
    const run = buildMonthInvoices(withPassport, novemberSessions, '2026-11', sampleSettings, '2026-11-30');
    expect(invoicesOf(run).find((i) => i.patientId === 'lucia')?.billTo).toMatchObject({ name: lucia.name, taxId: 'AB1234567', foreignId: { type: '03', country: 'FR' } });
    expect(run.warnings.filter((w) => w.kind === 'invalidTaxId')).toEqual([]);
    const noCountry = withPassport.map((p) => (p.id === 'lucia' ? { ...p, foreignId: { type: '03' as const, country: '' } } : p));
    expect(buildMonthInvoices(noCountry, novemberSessions, '2026-11', sampleSettings, '2026-11-30').warnings).toContainEqual({ kind: 'invalidTaxId', patientId: 'lucia', taxId: 'AB1234567' });
  });

  it('bills a minor to the tutor', () => {
    const invoices = invoicesOf(buildMonthInvoices(completed, novemberSessions, '2026-11', sampleSettings, '2026-11-30'));
    const daniel = invoices.find((i) => i.patientId === 'daniel');
    const { address, postalCode, city, province } = completed.find((p) => p.id === 'daniel')!.tutor!;
    expect(daniel?.billTo).toEqual({ name: 'Ana Lozano Prats', taxId: '44444444A', address, postalCode, city, province });
  });

  it('leaves a no-show out unless she marks it billable', () => {
    const marta = (run: InvoiceRun) => invoicesOf(run).find((i) => i.patientId === 'marta');
    expect(marta(buildMonthInvoices(completed, novemberSessions, '2026-11', sampleSettings, '2026-11-30'))?.lines).toHaveLength(1);
    const billed = novemberSessions.map((s) => (s.status === 'noShow' ? { ...s, noShowBillable: true } : s));
    const invoice = marta(buildMonthInvoices(completed, billed, '2026-11', sampleSettings, '2026-11-30'));
    expect(invoice?.lines.map((l) => l.sessionId)).toEqual(['2026-11-05T16:00', '2026-11-19T16:00']);
    expect(invoice?.totalCents).toBe(12_000);
  });

  it('prints one line per session with her concept, and freezes her details and design on the invoice', () => {
    const [lucia] = invoicesOf(buildMonthInvoices(completed, novemberSessions, '2026-11', sampleSettings, '2026-11-30'));
    expect(lucia.lines[0]).toEqual({
      description: 'Servicios Sanitarios, Atención Psicológica Online',
      date: '2026-11-02',
      sessionId: '2026-11-02T16:00',
      quantity: 1,
      unitCents: 6000,
      amountCents: 6000,
    });
    expect(lucia.issuer).toEqual(sampleSettings.fiscal);
    expect(lucia.legalText).toBe(sampleSettings.legalText);
    expect(lucia.template).toEqual(templatePresets['su-diseno']);
    const own = { ...templatePresets.clasica, concepts: { online: 'Terapia online', inPerson: 'Terapia en consulta' } };
    const [again] = invoicesOf(buildMonthInvoices(completed, novemberSessions, '2026-11', { ...sampleSettings, template: own }, '2026-11-30'));
    expect(again.lines[0].description).toBe('Terapia online');
    expect(again.template).toEqual(own);
  });

  it("addresses the invoice with the payer's own address and phone, the tutor's for a minor", () => {
    const address = { address: ' Calle Mayor 1, 2º B ', postalCode: '30001', city: 'Murcia', province: 'Murcia', phone: '600 000 001' };
    const withAddress = completed.map((p) => (p.id === 'lucia' ? { ...p, ...address } : p.tutor ? { ...p, address: 'Casa del menor', tutor: { ...p.tutor, ...address, phone: '' } } : p));
    const invoices = invoicesOf(buildMonthInvoices(withAddress, novemberSessions, '2026-11', sampleSettings, '2026-11-30'));
    expect(invoices.find((i) => i.patientId === 'lucia')?.billTo).toEqual({ name: 'Lucía Fernández Ortega', taxId: '11111111H', ...address, address: 'Calle Mayor 1, 2º B' });
    expect(invoices.find((i) => i.patientId === 'daniel')?.billTo).toStrictEqual({
      name: 'Ana Lozano Prats',
      taxId: '44444444A',
      address: 'Calle Mayor 1, 2º B',
      postalCode: '30001',
      city: 'Murcia',
      province: 'Murcia',
    });
  });

  it('issues nothing for a month without sessions', () => {
    expect(buildMonthInvoices(completed, novemberSessions, '2026-12', sampleSettings, '2026-12-31')).toEqual({ status: 'ready', invoices: [], warnings: [] });
  });
});

describe('lastDayOfMonth', () => {
  it('handles 30, 31 and leap-year February', () => {
    expect(['2026-11', '2026-10', '2026-02', '2028-02'].map(lastDayOfMonth)).toEqual(['2026-11-30', '2026-10-31', '2026-02-28', '2028-02-29']);
  });
});

describe('buildClinicInvoice', () => {
  const clinic: Clinic = {
    enabled: true,
    name: 'Clínica de ejemplo',
    taxId: 'B00000000',
    address: 'Avenida Inventada, 3',
    postalCode: '30001',
    city: 'Murcia',
    province: 'Murcia',
    lines: herClinicLines(),
    retentionPercent: 15,
    numbering: null,
  };
  const october = (c: Clinic, quantities: Record<string, number>) => buildClinicInvoice(c, quantities, '2026-10', sampleSettings, '2026-10-31');

  it('bills 50 basic sessions as her template does: 1.800 € less a 15% retention of 270 €, 1.530 € to pay', () => {
    const [invoice] = invoicesOf(october(clinic, { basica: 50 }));
    expect(invoice).toMatchObject({ kind: 'clinic', patientId: null, month: '2026-10', date: '2026-10-31', totalCents: 180_000, retention: { percent: 15, amountCents: 27_000 } });
    expect(invoice.lines).toEqual([{ description: 'Servicios Sanitarios, Atención Psicológica Básica', clinicLine: 'basica', quantity: 50, unitCents: 3600, amountCents: 180_000 }]);
    expect(amountDue(invoice)).toBe(153_000);
    expect(invoice.billTo).toEqual({ name: 'Clínica de ejemplo', taxId: 'B00000000', address: 'Avenida Inventada, 3', postalCode: '30001', city: 'Murcia', province: 'Murcia' });
  });

  it('prices a percentage line at its share of the price, in her order, with only the lines she billed', () => {
    const [invoice] = invoicesOf(october(clinic, { otros: 3, basica: 40, especializada: 0 }));
    expect(invoice.lines.map((l) => [l.clinicLine, l.quantity, l.unitCents, l.amountCents])).toEqual([
      ['basica', 40, 3600, 144_000],
      ['otros', 3, 4200, 12_600],
    ]);
    expect(invoice).toMatchObject({ totalCents: 156_600, retention: { percent: 15, amountCents: 23_490 } });
  });

  it('rounds the retention to the cent', () => {
    const taller: Clinic = { ...clinic, lines: [{ id: 'taller', label: 'Taller', enabled: true, price: { kind: 'percent', percent: 62.5, ofCents: 5000 } }] };
    expect(invoicesOf(october(taller, { taller: 1 }))[0]).toMatchObject({ totalCents: 3125, retention: { percent: 15, amountCents: 469 } });
  });

  it("carries no retention at 0 %, and a new professional's 7 %", () => {
    expect(invoicesOf(october({ ...clinic, retentionPercent: 0 }, { basica: 50 }))[0]).not.toHaveProperty('retention');
    expect(invoicesOf(october({ ...clinic, retentionPercent: 7 }, { basica: 50 }))[0].retention).toEqual({ percent: 7, amountCents: 12_600 });
  });

  it('leaves out a line she switched off, whatever its quantity', () => {
    const off: Clinic = { ...clinic, lines: clinic.lines.map((l) => (l.id === 'otros' ? { ...l, enabled: false } : l)) };
    expect(invoicesOf(october(off, { basica: 50, otros: 2 }))[0].lines.map((l) => l.clinicLine)).toEqual(['basica']);
  });

  it('blocks a billed line without a price and says which', () => {
    expect(october(clinic, { basica: 50, informe: 1 })).toMatchObject({ status: 'blocked', blocking: [{ kind: 'missingPrice', patientId: null, line: 'Informe psicológico' }] });
    expect(october(clinic, { basica: 50, informe: 0 }).status).toBe('ready');
  });

  it('continues the shared series after the patient invoices', () => {
    const patients = invoicesOf(buildMonthInvoices(completed, novemberSessions, '2026-11', sampleSettings, '2026-11-30'));
    const settings = { ...sampleSettings, numbering: advanceNumbering(sampleSettings.numbering, patients) };
    const [invoice] = invoicesOf(buildClinicInvoice(clinic, { basica: sampleClinicSessions }, '2026-11', settings, '2026-11-30'));
    expect(invoice).toMatchObject({ number: '2026-119', series: 'general', date: '2026-11-30', totalCents: sampleClinicSessions * 3600 });
  });

  it('uses its own series when it has one', () => {
    const own = { prefix: 'C', includeYear: true, digits: 2, yearlyReset: true, last: null };
    const [invoice] = invoicesOf(buildClinicInvoice({ ...clinic, numbering: own }, { basica: 48 }, '2026-11', sampleSettings, '2026-11-30'));
    expect(invoice).toMatchObject({ number: 'C2026-01', series: 'clinic', sequence: 1 });
  });

  it('issues nothing while disabled or with nothing to bill', () => {
    const none = { status: 'ready', invoices: [], warnings: [] };
    expect(october({ ...clinic, enabled: false }, { basica: 48 })).toEqual(none);
    expect(october(clinic, {})).toEqual(none);
    expect(october(clinic, { basica: 0, otros: 0 })).toEqual(none);
  });

  it('blocks without the address of the person billed', () => {
    const run = october({ ...clinic, address: '' }, { basica: 48 });
    expect(run).toMatchObject({ status: 'blocked', blocking: [{ kind: 'missingAddress', patientId: null, billTo: 'Clínica de ejemplo' }] });
  });

  it('blocks without their tax id', () => {
    const run = october({ ...clinic, taxId: ' ' }, { basica: 48 });
    expect(run).toMatchObject({ status: 'blocked', blocking: [{ kind: 'missingTaxId', patientId: null, billTo: 'Clínica de ejemplo' }] });
  });

  it('blocks without their name (RD 1619/2012 art. 6.1.d), as a clinic saved by the old Ajustes form may have', () => {
    const run = october({ ...clinic, name: ' ' }, { basica: 48 });
    expect(run).toMatchObject({ status: 'blocked', blocking: [{ kind: 'missingName', patientId: null }] });
    expect(october({ ...clinic, name: '', taxId: null, address: '' }, { basica: 48 })).toMatchObject({
      status: 'blocked',
      blocking: [{ kind: 'missingName' }, { kind: 'missingTaxId' }, { kind: 'missingAddress' }],
    });
  });
});

describe('buildMonthInvoices with informes', () => {
  const informe = (patch: Partial<Session> = {}): Session => ({
    id: 'inf-1', patientId: 'lucia', kind: 'report', date: '2026-11-03', time: '', modality: 'online', priceCents: 12_000, status: 'done', payment: null, source: 'panel', ...patch,
  });
  const november = (sessions: Session[], settings = sampleSettings) => buildMonthInvoices(completed, sessions, '2026-11', settings, '2026-11-30');
  const luciaOf = (run: InvoiceRun) => invoicesOf(run).find((i) => i.patientId === 'lucia')!;
  const without = november(novemberSessions);

  it("puts an informe on its patient's month invoice, after her sessions, worded by her template at its own price", () => {
    const run = november([...novemberSessions, informe()]);
    const invoice = luciaOf(run);
    expect(invoice.lines.slice(0, -1)).toEqual(luciaOf(without).lines);
    expect(invoice.lines.at(-1)).toEqual({ description: 'Informe psicológico', date: '2026-11-03', sessionId: 'inf-1', quantity: 1, unitCents: 12_000, amountCents: 12_000 });
    expect(invoice.totalCents).toBe(luciaOf(without).totalCents + 12_000);
    // It joins its patient's invoice: no invoice more, the same numbers.
    expect(invoicesOf(run).map((i) => i.number)).toEqual(invoicesOf(without).map((i) => i.number));
    // Not paid yet, it is among the sessions Cerrar el mes shows as sin cobrar.
    expect(run.warnings).toContainEqual({ kind: 'unpaid', patientId: 'lucia', sessionIds: expect.arrayContaining(['inf-1']) });
  });

  it('bills a month that has only an informe for a patient', () => {
    const invoices = invoicesOf(november([informe()]));
    expect(invoices.map((i) => [i.patientId, i.lines.length, i.totalCents])).toEqual([['lucia', 1, 12_000]]);
  });

  it('words it as she does in Ajustes > Plantilla, and as the default on a design saved before informes', () => {
    const own = { ...templatePresets['su-diseno'], concepts: { ...templatePresets['su-diseno'].concepts, report: 'Informe clínico' } };
    expect(luciaOf(november([informe()], { ...sampleSettings, template: own })).lines[0].description).toBe('Informe clínico');
    const older = { ...templatePresets.minima, concepts: { online: 'Terapia online', inPerson: 'Terapia' } };
    expect(luciaOf(november([informe()], { ...sampleSettings, template: older })).lines[0].description).toBe('Informe psicológico');
  });
});
