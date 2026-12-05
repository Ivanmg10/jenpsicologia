import { describe, expect, it } from 'vitest';
import { buildClinicInvoice, buildMonthInvoices, type InvoiceRun } from '../invoices';
import { herClinicLines } from '../clinic';
import type { Clinic, Invoice, Patient, Settings } from '../types';
import { octoberSessions, samplePatients, sampleSettings } from '../../sample';
import { initialVerifactuState, printedQrUrl, registerAnnulment, registerInvoices, VerifactuError, verifactuProblems } from './index';
import type { RegistroAlta } from './types';

// Fictional practice from the design data. 89890001K is the AEAT's own example NIF.
const settings: Settings = { ...sampleSettings, fiscal: { ...sampleSettings.fiscal, taxId: '89890001-k' } };
const madeUpDni = (n: number) => {
  const digits = String(10_000_000 + n);
  return digits + 'TRWAGMYFPDXBNJZSQVHLCKE'[Number(digits) % 23];
};
const patients: Patient[] = samplePatients.map((p) => (p.dni || p.tutor ? p : { ...p, dni: madeUpDni(p.number) }));
const invoicesOf = (run: InvoiceRun): Invoice[] => {
  if (run.status === 'blocked') throw new Error(JSON.stringify(run.blocking));
  return run.invoices;
};
const october = invoicesOf(buildMonthInvoices(patients, octoberSessions, '2026-10', settings, '2026-10-31'));
const now = new Date('2026-11-23T16:40:00Z');
// An invented producer of the system, with a made-up company NIF.
const producer = { name: 'Programas Inventados S.L.', taxId: 'B12345674', address: 'Calle Falsa, 1, 30001 Murcia', place: 'Murcia', signedOn: '2026-12-05' };
const altas = (records: unknown[]) => records as RegistroAlta[];
const soma: Clinic = { enabled: true, name: 'Söma, Salud y Bienestar', taxId: 'B12345674', address: 'Avenida Inventada, 3, Murcia', lines: herClinicLines(), retentionPercent: 15, numbering: null };

describe('registerInvoices', () => {
  it('dates the operation on the last day of the month it bills when the invoice is issued on another day (FechaOperacion)', async () => {
    // "Fecha en la que se ha realizado la operación siempre que sea diferente a la fecha de expedición" (Diseño de
    // registros v1.0); a monthly invoice's operation date is the month's last day (AEAT, FAQ on facturas recapitulativas).
    const late = invoicesOf(buildClinicInvoice(soma, { basica: 20 }, '2026-11', settings, '2026-12-05'));
    const { state } = await registerInvoices(initialVerifactuState, [october[0], ...late], settings, new Date('2026-12-05T10:00:00Z'));
    const [onTheDay, afterIt] = altas(state.records);
    expect(onTheDay.IDFactura.FechaExpedicionFactura).toBe('31-10-2026');
    expect(onTheDay).not.toHaveProperty('FechaOperacion');
    expect(afterIt.IDFactura.FechaExpedicionFactura).toBe('05-12-2026');
    expect(afterIt.FechaOperacion).toBe('30-11-2026');
  });

  it('dates the operation on the last session\'s day when the month closed early (FechaOperacion never after the issue date)', async () => {
    // October held until the 29th, closed on the 30th: its operations are done by the 29th, not the 31st.
    const early = invoicesOf(buildMonthInvoices(patients, octoberSessions, '2026-10', settings, '2026-10-30'));
    const lastSession = early[0].lines.reduce((latest, l) => (l.date! > latest ? l.date! : latest), '');
    const { state } = await registerInvoices(initialVerifactuState, early, settings, new Date('2026-10-30T10:00:00Z'));
    const [first] = altas(state.records);
    expect(first.IDFactura.FechaExpedicionFactura).toBe('30-10-2026');
    expect(first.FechaOperacion).toBe(lastSession.split('-').reverse().join('-'));
    expect(altas(state.records).every((r) => !r.FechaOperacion || r.FechaOperacion.split('-').reverse().join('-') <= '2026-10-30')).toBe(true);
    // A patient whose last session was on the day of issue needs no FechaOperacion.
    const sameDay = { ...early[0], lines: early[0].lines.map((l, i) => (i === 0 ? { ...l, date: '2026-10-30' } : l)) };
    const [onTheDay] = altas((await registerInvoices(initialVerifactuState, [sameDay], settings, new Date('2026-10-30T10:00:00Z'))).state.records);
    expect(onTheDay).not.toHaveProperty('FechaOperacion');
  });

  it('builds the registro de alta of an exempt health invoice', async () => {
    const { state } = await registerInvoices(initialVerifactuState, october.slice(0, 1), settings, now);
    const [first] = october;
    const { Huella, SistemaInformatico, ...record } = altas(state.records)[0];
    expect(record).toEqual({
      tipo: 'alta',
      IDVersion: '1.0',
      IDFactura: { IDEmisorFactura: '89890001K', NumSerieFactura: first.number, FechaExpedicionFactura: '31-10-2026' },
      NombreRazonEmisor: 'Jennifer Márquez García',
      TipoFactura: 'F1',
      DescripcionOperacion: [...new Set(first.lines.map((l) => l.description))].join('; '),
      Destinatarios: [{ NombreRazon: first.billTo.name, NIF: first.billTo.taxId }],
      Desglose: [{ Impuesto: '01', ClaveRegimen: '01', OperacionExenta: 'E1', BaseImponibleOimporteNoSujeto: (first.totalCents / 100).toFixed(2) }],
      CuotaTotal: '0.00',
      ImporteTotal: (first.totalCents / 100).toFixed(2),
      Encadenamiento: { PrimerRegistro: 'S' },
      FechaHoraHusoGenRegistro: '2026-11-23T17:40:00+01:00',
      TipoHuella: '01',
    });
    expect(Huella).toMatch(/^[0-9A-F]{64}$/);
    expect(SistemaInformatico).toMatchObject({ NombreSistemaInformatico: 'Panel Edén', IndicadorMultiplesOT: 'N' });
  });

  it("describes an invoice with an informe by its lines' concepts, informe included, at the invoice's total", async () => {
    const informe = { id: 'inf-1', patientId: october[0].patientId!, kind: 'report' as const, date: '2026-10-20', time: '', modality: 'online' as const, priceCents: 12_000, status: 'done' as const, payment: null, source: 'panel' as const };
    const [withInforme] = invoicesOf(buildMonthInvoices(patients, [...octoberSessions, informe], '2026-10', settings, '2026-10-31')).filter((i) => i.patientId === informe.patientId);
    const { state } = await registerInvoices(initialVerifactuState, [withInforme], settings, now);
    const [record] = altas(state.records);
    const concepts = [...new Set(withInforme.lines.map((l) => l.description))];
    expect(concepts.at(-1)).toBe('Informe psicológico');
    expect(record.DescripcionOperacion).toBe(concepts.join('; '));
    expect(record.ImporteTotal).toBe((withInforme.totalCents / 100).toFixed(2));
  });

  it('chains the records in order and stamps each invoice with its record', async () => {
    const { invoices, state } = await registerInvoices(initialVerifactuState, october, settings, now);
    const records = altas(state.records);
    expect(records).toHaveLength(october.length);
    records.slice(1).forEach((record, i) => {
      const previous = records[i];
      expect(record.Encadenamiento).toEqual({ RegistroAnterior: { ...previous.IDFactura, Huella: previous.Huella } });
    });
    expect(state.lastHash).toBe(records.at(-1)?.Huella);
    invoices.forEach((invoice, i) => {
      expect(invoice).toEqual({ ...october[i], verifactu: { hash: records[i].Huella, generatedAt: '2026-11-23T17:40:00+01:00', status: 'recorded' } });
    });
  });

  it('records from her first invoice without a QR to print until sending is active, in registro and test mode', async () => {
    expect(initialVerifactuState.mode).toBe('registro');
    for (const mode of ['registro', 'test'] as const) {
      const { invoices } = await registerInvoices({ ...initialVerifactuState, mode }, october.slice(0, 1), settings, now);
      expect(invoices[0].verifactu).toEqual({ hash: expect.stringMatching(/^[0-9A-F]{64}$/), generatedAt: '2026-11-23T17:40:00+01:00', status: mode === 'test' ? 'test' : 'recorded' });
      expect(printedQrUrl(invoices[0].verifactu)).toBeNull();
    }
  });

  it('never prints a QR kept from a test record, even one an older version stored', () => {
    const old = { hash: 'A'.repeat(64), generatedAt: '2026-11-23T17:40:00+01:00', qrUrl: 'https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR?nif=1', status: 'test' as const };
    expect(printedQrUrl(old)).toBeNull();
    expect(printedQrUrl({ ...old, status: 'recorded' })).toBeNull();
    expect(printedQrUrl({ ...old, status: 'pending' })).toBe(old.qrUrl);
    expect(printedQrUrl(undefined)).toBeNull();
  });

  it('continues the chain it is given', async () => {
    const first = await registerInvoices(initialVerifactuState, october.slice(0, 2), settings, now);
    const second = await registerInvoices(first.state, october.slice(2, 3), settings, new Date('2026-11-24T09:00:00Z'));
    const [, last] = altas(first.state.records);
    expect(second.state.records.slice(0, 2)).toEqual(first.state.records);
    expect(altas(second.state.records)[2].Encadenamiento).toEqual({ RegistroAnterior: { ...last.IDFactura, Huella: last.Huella } });
  });

  it('is deterministic for a given now', async () => {
    const a = await registerInvoices(initialVerifactuState, october, settings, now);
    const b = await registerInvoices(initialVerifactuState, october, settings, now);
    expect(b).toEqual(a);
  });

  it("bills a minor's tutor and the clinic as the recipients they are", async () => {
    const tutorInvoice = october.find((i) => i.patientId === 'daniel');
    if (!tutorInvoice) throw new Error('Daniel has an October invoice in the design data');
    const clinicInvoices = invoicesOf(buildClinicInvoice(soma, { basica: 50 }, '2026-10', settings, '2026-10-31'));
    const { state } = await registerInvoices(initialVerifactuState, [tutorInvoice, ...clinicInvoices], settings, now);
    expect(altas(state.records).map((r) => r.Destinatarios)).toEqual([
      [{ NombreRazon: 'Ana Lozano Prats', NIF: '44444444A' }],
      [{ NombreRazon: 'Söma, Salud y Bienestar', NIF: 'B12345674' }],
    ]);
  });

  it('records a clinic invoice at its total before the IRPF retention, the base of its exempt desglose', async () => {
    // 1.800 € billed, 270 € withheld, 1.530 € paid: ImporteTotal is 1800.00 (AEAT developer FAQ v1.3, section 20).
    const [invoice] = invoicesOf(buildClinicInvoice(soma, { basica: 50 }, '2026-10', settings, '2026-10-31'));
    expect(invoice.retention).toEqual({ percent: 15, amountCents: 27_000 });
    const [record] = altas((await registerInvoices(initialVerifactuState, [invoice], settings, now)).state.records);
    expect(record.ImporteTotal).toBe('1800.00');
    expect(record.CuotaTotal).toBe('0.00');
    expect(record.Desglose).toEqual([{ Impuesto: '01', ClaveRegimen: '01', OperacionExenta: 'E1', BaseImponibleOimporteNoSujeto: '1800.00' }]);
  });

  it('identifies a recipient with a foreign document by IDOtro: its country, its kind (lista L7) and its number', async () => {
    const kinds = [
      { foreignId: { type: '02', country: 'FR' }, taxId: 'fr 12345678901', id: 'FR12345678901' },
      { foreignId: { type: '03', country: 'FR' }, taxId: 'ab1234567', id: 'AB1234567' },
      { foreignId: { type: '03', country: 'ES' }, taxId: 'PAA123456', id: 'PAA123456' },
      { foreignId: { type: '04', country: 'DE' }, taxId: 'T22000129', id: 'T22000129' },
      { foreignId: { type: '05', country: 'GB' }, taxId: 'RC-2024-0042', id: 'RC-2024-0042' },
      { foreignId: { type: '06', country: 'MA' }, taxId: 'X-778899', id: 'X-778899' },
    ] as const;
    const invoices = kinds.map((k, i) => ({ ...october[i], billTo: { ...october[i].billTo, taxId: k.taxId, foreignId: k.foreignId } }));
    const { state } = await registerInvoices(initialVerifactuState, invoices, settings, now);
    expect(altas(state.records).map((r) => r.Destinatarios)).toEqual(
      kinds.map((k, i) => [{ NombreRazon: invoices[i].billTo.name, IDOtro: { CodigoPais: k.foreignId.country, IDType: k.foreignId.type, ID: k.id } }]),
    );
  });

  it('keeps a Spanish DNI or NIE in NIF, and an old document typed without its kind as IDOtro 06', async () => {
    const nie = { ...october[0], billTo: { ...october[0].billTo, taxId: 'x0000000t' } };
    const old = { ...october[1], billTo: { ...october[1].billTo, taxId: 'P-1234567890' } };
    const { state } = await registerInvoices(initialVerifactuState, [nie, old], settings, now);
    expect(altas(state.records).map((r) => r.Destinatarios)).toEqual([
      [{ NombreRazon: nie.billTo.name, NIF: 'X0000000T' }],
      [{ NombreRazon: old.billTo.name, IDOtro: { IDType: '06', ID: 'P-1234567890' } }],
    ]);
  });

  it('chains the same whatever document identifies the recipient: the huella leaves it out', async () => {
    const passport = october.slice(0, 2).map((i) => ({ ...i, billTo: { ...i.billTo, taxId: 'AB1234567', foreignId: { type: '03' as const, country: 'FR' } } }));
    const spanish = await registerInvoices(initialVerifactuState, october.slice(0, 2), settings, now);
    const foreign = await registerInvoices(initialVerifactuState, passport, settings, now);
    expect(foreign.state.records.map((r) => r.Huella)).toEqual(spanish.state.records.map((r) => r.Huella));
    expect(foreign.state.lastHash).toBe(spanish.state.lastHash);
  });

  it('registers a corrective invoice by substitution, with its R type and what the replaced invoice declared', async () => {
    const issued = await registerInvoices(initialVerifactuState, october.slice(0, 1), settings, now);
    const original = october[0];
    const rectification = { type: 'R4' as const, reason: 'Corrección de datos de la factura', corrected: { number: original.number, date: original.date, baseCents: original.totalCents, taxCents: 0 } };
    const correction: Invoice = { ...original, number: '2026-200', date: '2026-11-23', corrects: original.number, rectification, totalCents: 1000 };
    const { state } = await registerInvoices(issued.state, [correction], settings, now);
    expect(altas(state.records)[1]).toMatchObject({
      TipoFactura: 'R4',
      TipoRectificativa: 'S',
      FacturasRectificadas: [{ IDEmisorFactura: '89890001K', NumSerieFactura: original.number, FechaExpedicionFactura: '31-10-2026' }],
      ImporteRectificacion: { BaseRectificada: (original.totalCents / 100).toFixed(2), CuotaRectificada: '0.00' },
      ImporteTotal: '10.00',
    });
    const r1 = await registerInvoices(issued.state, [{ ...correction, rectification: { ...rectification, type: 'R1' } }], settings, now);
    expect(altas(r1.state.records)[1].TipoFactura).toBe('R1');
  });

  it('names an invoice issued before this system recorded from what the rectification carries', async () => {
    const rectification = { type: 'R4' as const, reason: 'Corrección de datos de la factura', corrected: { number: '26-077', date: '2026-09-30', baseCents: 24_000, taxCents: 0 } };
    const correction: Invoice = { ...october[0], number: '2026-201', date: '2026-11-23', corrects: '26-077', rectification };
    const { state } = await registerInvoices(initialVerifactuState, [correction], settings, now);
    expect(altas(state.records)[0]).toMatchObject({
      TipoFactura: 'R4',
      TipoRectificativa: 'S',
      FacturasRectificadas: [{ IDEmisorFactura: '89890001K', NumSerieFactura: '26-077', FechaExpedicionFactura: '30-09-2026' }],
      ImporteRectificacion: { BaseRectificada: '240.00', CuotaRectificada: '0.00' },
    });
  });

  it('refuses a corrective invoice without its cause and amounts, registering nothing', async () => {
    const stray: Invoice = { ...october[0], number: '2026-201', date: '2026-11-23', corrects: '1999-001' };
    await expect(registerInvoices(initialVerifactuState, [stray], settings, now)).rejects.toThrow('1999-001');
  });
});

describe('the producer in the records', () => {
  it('names the producer from Ajustes, VeriFactu in every record it generates', async () => {
    const { state } = await registerInvoices(initialVerifactuState, october.slice(0, 1), { ...settings, verifactuProducer: producer }, now);
    const annulled = await registerAnnulment(state, october[0].number, now, producer);
    expect(annulled.records.map((r) => [r.SistemaInformatico.NombreRazon, r.SistemaInformatico.NIF])).toEqual([
      ['Programas Inventados S.L.', 'B12345674'],
      ['Programas Inventados S.L.', 'B12345674'],
    ]);
  });

  it('refuses to send records without the producer complete, and keeps recording without it', async () => {
    expect(verifactuProblems(october.slice(0, 1), 'production', now, undefined)).toEqual([
      { kind: 'producer', gaps: ['el nombre o la razón social', 'el NIF', 'la dirección', 'el lugar de firma', 'la fecha de firma'] },
    ]);
    expect(verifactuProblems(october.slice(0, 1), 'production', now, producer)).toEqual([]);
    expect(verifactuProblems(october.slice(0, 1), 'registro', now, undefined)).toEqual([]);
  });
});

describe('verifactuProblems', () => {
  it('refuses an invoice dated after today on her calendar, registering nothing', async () => {
    const november = { ...october[0], date: '2026-11-30' };
    expect(verifactuProblems([november], 'test', now, undefined)).toEqual([{ kind: 'futureDate', number: november.number, date: '2026-11-30' }]);
    await expect(registerInvoices(initialVerifactuState, [october[1], november], settings, now)).rejects.toThrow(VerifactuError);
    expect(verifactuProblems([november], 'test', new Date('2026-11-29T23:00:00Z'), undefined)).toEqual([]);
  });

  it('refuses number characters the AEAT does not accept', () => {
    const bad = ['Nº 2026-1', 'A"1', "A'1", 'A<1', 'A>1', 'A=1', '', 'x'.repeat(61)].map((number) => ({ ...october[0], number }));
    expect(verifactuProblems(bad, 'test', now, undefined).map((p) => p.kind)).toEqual(bad.map(() => 'numberCharacters'));
    expect(verifactuProblems([{ ...october[0], number: 'EP/2026-001 (A)' }], 'test', now, undefined)).toEqual([]);
  });

  it("accepts the sample's placeholder NIF in test mode only: registro records are sent later", () => {
    const placeholder = { ...october[0], issuer: { ...october[0].issuer, taxId: '[NIF]' } };
    expect(verifactuProblems([placeholder, placeholder], 'test', now, undefined)).toEqual([]);
    expect(verifactuProblems([placeholder, placeholder], 'registro', now, undefined)).toEqual([{ kind: 'issuerNif', nif: '[NIF]' }]);
    expect(verifactuProblems([placeholder, placeholder], 'production', now, producer)).toEqual([{ kind: 'issuerNif', nif: '[NIF]' }]);
  });
});

describe('production mode', () => {
  it('marks records pending and points the QR at the production service', async () => {
    const { invoices } = await registerInvoices({ ...initialVerifactuState, mode: 'production' }, october.slice(0, 1), { ...settings, verifactuProducer: producer }, now);
    expect(invoices[0].verifactu).toMatchObject({ status: 'pending' });
    expect(invoices[0].verifactu?.qrUrl).toMatch(/^https:\/\/www2\.agenciatributaria\.gob\.es\/wlpl\/TIKE-CONT\/ValidarQR\?nif=89890001K&/);
  });
});

describe('registerAnnulment', () => {
  it('chains a registro de anulación for an invoice already registered', async () => {
    const issued = await registerInvoices(initialVerifactuState, october.slice(0, 2), settings, now);
    const state = await registerAnnulment(issued.state, october[0].number, now, undefined);
    const [first, second, annulment] = state.records;
    expect(annulment).toMatchObject({
      tipo: 'anulacion',
      IDFactura: { IDEmisorFacturaAnulada: '89890001K', NumSerieFacturaAnulada: october[0].number, FechaExpedicionFacturaAnulada: '31-10-2026' },
      Encadenamiento: { RegistroAnterior: { ...(second as RegistroAlta).IDFactura, Huella: second.Huella } },
    });
    expect(state.lastHash).toBe(annulment.Huella);
    expect(first.Huella).not.toBe(annulment.Huella);
    await expect(registerAnnulment(state, '1999-001', now, undefined)).rejects.toThrow();
  });
});
