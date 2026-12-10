import { describe, expect, it } from 'vitest';
import { invoiceOf, sampleInvoices } from '../documents/fixtures';
import { sampleSettings } from '../sample';
import { buildRectification, correctionOf, ledgerTotal, periodLedger, rectifyCauses, rectifyProblems, standingInvoices, type RectifyEdits } from './rectify';
import type { Invoice, Settings } from './types';
import { initialVerifactuState, registerInvoices, regFactuXml, submissions } from './verifactu';

// November of the design data issued (2026-108 to 2026-118), so the series' last number is 118.
const lastIssued = sampleInvoices.at(-1)!;
const settings: Settings = { ...sampleSettings, numbering: { ...sampleSettings.numbering, last: { year: lastIssued.year, sequence: lastIssued.sequence } } };
const lucia = invoiceOf('lucia');
const editsOf = (invoice: Invoice): RectifyEdits => ({ billTo: { ...invoice.billTo }, lines: invoice.lines.map((l) => ({ ...l })), retentionPercent: invoice.retention?.percent ?? 0 });
const clinicInvoice: Invoice = {
  ...lucia,
  kind: 'clinic',
  patientId: null,
  billTo: { name: 'Clínica de ejemplo', taxId: 'B00000000', address: 'Avenida Inventada, 3' },
  lines: [{ description: 'Servicios Sanitarios, Atención Psicológica Básica', clinicLine: 'basica', quantity: 50, unitCents: 3600, amountCents: 180_000 }],
  totalCents: 180_000,
  retention: { percent: 15, amountCents: 27_000 },
};

describe('buildRectification', () => {
  it('corrects an informe line like any other: its price, its concept, the total and the record', async () => {
    const informe = { description: 'Informe psicológico', date: '2026-11-20', sessionId: 'inf-1', quantity: 1, unitCents: 12_000, amountCents: 12_000 };
    const original = { ...lucia, lines: [...lucia.lines, informe], totalCents: lucia.totalCents + 12_000 };
    const edits = editsOf(original);
    edits.lines[edits.lines.length - 1] = { ...informe, description: 'Informe psicológico de seguimiento', unitCents: 10_000, amountCents: 0 };
    const r = buildRectification(original, edits, 'amount', [...sampleInvoices, original], settings, '2026-12-02');
    expect(r.lines.at(-1)).toEqual({ description: 'Informe psicológico de seguimiento', date: '2026-11-20', sessionId: 'inf-1', quantity: 1, unitCents: 10_000, amountCents: 10_000 });
    expect(r.totalCents).toBe(lucia.totalCents + 10_000);
    expect(r.rectification).toMatchObject({ type: 'R1', corrected: { baseCents: original.totalCents } });
  });

  it('replaces the invoice with the next number of the rectificativas\' own series, naming the one it corrects', () => {
    const edits = { ...editsOf(lucia), billTo: { ...lucia.billTo, name: 'Lucía Fernández Ortega', taxId: '11111111h', address: ' Calle Mayor 3, 30001 Murcia ' } };
    edits.billTo.name = 'Lucia Fernandez';
    const r = buildRectification(lucia, edits, 'data', sampleInvoices, settings, '2026-12-02');
    expect(r).toMatchObject({
      number: 'R2026-001',
      series: 'rectification',
      sequence: 1,
      year: 2026,
      date: '2026-12-02',
      month: lucia.month,
      patientId: lucia.patientId,
      corrects: lucia.number,
      billTo: { name: 'Lucia Fernandez', taxId: '11111111H', address: 'Calle Mayor 3, 30001 Murcia' },
      totalCents: lucia.totalCents,
      rectification: { type: 'R4', corrected: { number: lucia.number, date: lucia.date, baseCents: lucia.totalCents, taxCents: 0 } },
    });
  });

  it('corrects the document of the person billed to a foreign one, checked like the patient file checks it (R4)', () => {
    const edits = { ...editsOf(lucia), billTo: { ...lucia.billTo, taxId: 'ab 1234567', foreignId: { type: '03' as const, country: 'FR' } } };
    const r = buildRectification(lucia, edits, 'data', sampleInvoices, settings, '2026-12-02');
    expect(r.billTo).toMatchObject({ taxId: 'AB1234567', foreignId: { type: '03', country: 'FR' } });
    expect(rectifyProblems(lucia, { ...edits, billTo: { ...edits.billTo, foreignId: { type: '03', country: '' } } }, sampleInvoices, settings, '2026-12-02')).toContain('Elige el país que lo expidió');
    // Only the kind of document changed: that is a change too.
    const relabelled = { ...lucia, billTo: { ...lucia.billTo, taxId: 'AB1234567', foreignId: { type: '06' as const, country: 'FR' } } };
    expect(rectifyProblems(relabelled, { ...editsOf(relabelled), billTo: { ...relabelled.billTo, foreignId: { type: '03', country: 'FR' } } }, sampleInvoices, settings, '2026-12-02')).toEqual([]);
  });

  it("corrects a clinic invoice keeping the clinic's retention rate, recomputed on the new amount", () => {
    const edits = { ...editsOf(clinicInvoice), lines: [{ ...clinicInvoice.lines[0], quantity: 48 }] };
    const r = buildRectification(clinicInvoice, edits, 'amount', sampleInvoices, settings, '2026-12-02');
    expect(r).toMatchObject({ kind: 'clinic', totalCents: 172_800, retention: { percent: 15, amountCents: 25_920 } });
    expect(r.lines[0]).toMatchObject({ clinicLine: 'basica', quantity: 48, amountCents: 172_800 });
    expect(r.rectification?.corrected).toMatchObject({ baseCents: 180_000, taxCents: 0 });
    expect(buildRectification(lucia, editsOf({ ...lucia, billTo: { ...lucia.billTo, name: 'Otra' } }), 'data', sampleInvoices, settings, '2026-12-02')).not.toHaveProperty('retention');
  });

  it("changes only the clinic's retention rate: the lines and total stay, the retention follows the new rate", () => {
    // Her first invoice took 15% when the clinic should withhold 7% (a professional's first years, RIRPF art. 95.1).
    const seven = { ...editsOf(clinicInvoice), retentionPercent: 7 };
    expect(rectifyProblems(clinicInvoice, seven, sampleInvoices, settings, '2026-12-02')).toEqual([]);
    const r = buildRectification(clinicInvoice, seven, 'amount', sampleInvoices, settings, '2026-12-02');
    expect(r).toMatchObject({ kind: 'clinic', totalCents: 180_000, retention: { percent: 7, amountCents: 12_600 }, rectification: { type: 'R1' } });
    expect(r.lines).toEqual(clinicInvoice.lines);
    expect(buildRectification(clinicInvoice, { ...seven, retentionPercent: 0 }, 'amount', sampleInvoices, settings, '2026-12-02')).not.toHaveProperty('retention');
    // A clinic invoice issued without one takes the rate she gives.
    const none = { ...clinicInvoice, retention: undefined };
    expect(buildRectification(none, { ...editsOf(none), retentionPercent: 15 }, 'amount', sampleInvoices, settings, '2026-12-02').retention).toEqual({ percent: 15, amountCents: 27_000 });
  });

  it('refuses a retention rate out of range or with more than two decimals', () => {
    for (const rate of [100, -1, 7.555, Number.NaN]) {
      expect(rectifyProblems(clinicInvoice, { ...editsOf(clinicInvoice), retentionPercent: rate }, sampleInvoices, settings, '2026-12-02')).toEqual(['Retención de 0 a 99,99 %']);
    }
  });

  it('offers only the causes her exempt services can have: the amount (R1) and any other data (R4)', () => {
    // R2 and R3 (art. 80 Tres y Cuatro Ley 37/1992) recover VAT charged on taxed operations; she charges none.
    expect(Object.fromEntries(rectifyCauses.map((c) => [c.cause, c.type]))).toEqual({ amount: 'R1', data: 'R4' });
    // Not being paid leaves the invoice as issued: it is no correction.
    expect(rectifyCauses.map((c) => c.label).join(' ')).not.toMatch(/impago|cobrar|concurso/i);
  });

  it('keeps the whole address of the person billed, as she corrects it', () => {
    const place = { address: 'Calle de la Gloria, 12', postalCode: '30003', city: 'Murcia', province: 'Murcia' };
    const original = { ...lucia, billTo: { ...lucia.billTo, ...place } };
    const moved = { ...editsOf(original), billTo: { ...original.billTo, address: 'Calle Nueva, 5', postalCode: '30005', city: 'Murcia', province: 'Murcia' } };
    expect(buildRectification(original, moved, 'data', sampleInvoices, settings, '2026-12-02').billTo).toMatchObject({ address: 'Calle Nueva, 5', postalCode: '30005', city: 'Murcia', province: 'Murcia' });
    expect(rectifyProblems(original, { ...moved, billTo: { ...moved.billTo, address: ' ' } }, sampleInvoices, settings, '2026-12-02')).toContain('Escribe la dirección');
  });

  it('recomputes line amounts and the total from what she typed', () => {
    const edits = editsOf(lucia);
    edits.lines = [...edits.lines.slice(1), { description: 'Sesión extra', quantity: 2, unitCents: 3000, amountCents: 0 }];
    const r = buildRectification(lucia, edits, 'amount', sampleInvoices, settings, '2026-12-02');
    expect(r.lines.at(-1)?.amountCents).toBe(6000);
    expect(r.totalCents).toBe(lucia.totalCents - lucia.lines[0].amountCents + 6000);
    expect(r.rectification?.type).toBe('R1');
  });

  it('starts the new year at 1 when her series resets yearly', () => {
    const edits = { ...editsOf(lucia), billTo: { ...lucia.billTo, name: 'Otra' } };
    const after = { ...settings, rectificationNumbering: { ...settings.numbering, prefix: 'R', last: { year: 2026, sequence: 4 } } };
    expect(buildRectification(lucia, edits, 'data', sampleInvoices, after, '2026-12-30').number).toBe('R2026-005');
    expect(buildRectification(lucia, edits, 'data', sampleInvoices, after, '2027-01-04').number).toBe('R2027-001');
  });

  it('refuses an unchanged copy, empty fields, bad amounts and an invoice already replaced', () => {
    expect(rectifyProblems(lucia, editsOf(lucia), sampleInvoices, settings, '2026-12-02')).toEqual(['No has cambiado nada']);
    const broken = { billTo: { name: ' ', taxId: '' }, lines: [{ description: '', quantity: 0, unitCents: -1, amountCents: 0 }], retentionPercent: 0 };
    expect(rectifyProblems(lucia, broken, sampleInvoices, settings, '2026-12-02')).toEqual(['Escribe el nombre', 'Escribe el DNI o NIF', 'Escribe la dirección', 'Cada línea necesita un concepto', 'Revisa cantidades e importes']);
    expect(rectifyProblems(lucia, { ...editsOf(lucia), lines: [] }, sampleInvoices, settings, '2026-12-02')).toContain('Deja al menos una línea');
    const edits = { ...editsOf(lucia), billTo: { ...lucia.billTo, name: 'Otra' } };
    const r = buildRectification(lucia, edits, 'data', sampleInvoices, settings, '2026-12-02');
    expect(rectifyProblems(lucia, edits, [...sampleInvoices, r], settings, '2026-12-02')).toEqual(['Ya la rectifica la R2026-001', 'La R2026-001 ya existe: cambia la serie de rectificativas en Ajustes, Facturación']);
    // A series set to print numbers already issued is refused, never issued twice.
    const clashing = { ...settings, rectificationNumbering: { ...settings.numbering, last: { year: 2026, sequence: 107 } } };
    expect(rectifyProblems(invoiceOf('marta'), { ...editsOf(invoiceOf('marta')), billTo: { ...invoiceOf('marta').billTo, name: 'Otra' } }, sampleInvoices, clashing, '2026-12-02')).toEqual([
      'La 2026-108 ya existe: cambia la serie de rectificativas en Ajustes, Facturación',
    ]);
    expect(() => buildRectification(lucia, editsOf(lucia), 'data', sampleInvoices, settings, '2026-12-02')).toThrow('No has cambiado nada');
  });

  it('lets the correction stand in for the original in totals', () => {
    const edits = editsOf(lucia);
    edits.lines = edits.lines.slice(1);
    const r = buildRectification(lucia, edits, 'amount', sampleInvoices, settings, '2026-12-02');
    const all = [...sampleInvoices, r];
    expect(correctionOf(all, lucia)?.number).toBe(r.number);
    const standing = standingInvoices(all);
    expect(standing).toHaveLength(sampleInvoices.length);
    expect(standing.some((i) => i.number === lucia.number)).toBe(false);
    const total = (list: Invoice[]) => list.reduce((s, i) => s + i.totalCents, 0);
    expect(total(standing)).toBe(total(sampleInvoices) - lucia.lines[0].amountCents);
  });
});

describe('periodLedger', () => {
  const total = (invoice: Invoice) => invoice.totalCents;
  const fix = (original: Invoice, date: string, all: Invoice[], amount: number) => {
    const edits = editsOf(original);
    edits.lines = [{ ...edits.lines[0], quantity: 1, unitCents: amount }];
    const last = all.filter((i) => i.series === 'rectification').length;
    const numbering = { ...settings.rectificationNumbering, last: last ? { year: 2026, sequence: last } : null };
    return buildRectification(original, edits, 'amount', all, { ...settings, rectificationNumbering: numbering }, date);
  };

  it('counts each sale once in every split of time, and never changes a period already counted', () => {
    const a = { ...lucia, date: '2026-09-30', month: '2026-09' };
    const r1 = fix(a, '2026-10-05', [a], 25_000);
    const r2 = fix(r1, '2026-12-09', [a, r1], 20_000);
    const all = [a, r1, r2];
    const sum = (period: Invoice[]) => ledgerTotal(periodLedger(period, all), total);
    // Each correction in its own quarter: the third quarter keeps a, the fourth adds what changed.
    expect(sum([a])).toBe(lucia.totalCents);
    expect(sum([r1, r2])).toBe(20_000 - lucia.totalCents);
    // Every split of the same invoices adds up to what stands at the end.
    for (const split of [[[a, r1, r2]], [[a], [r1, r2]], [[a, r1], [r2]], [[a], [r1], [r2]]]) {
      expect(split.reduce((s, period) => s + sum(period), 0)).toBe(20_000);
    }
    expect(periodLedger([a, r1, r2], all).map((row) => [row.invoice.number, row.sign, row.replacedBy?.number])).toEqual([
      [a.number, 0, r1.number],
      [r1.number, 0, r2.number],
      [r2.number, 1, undefined],
    ]);
  });
});

describe('the VeriFactu record of a rectification', () => {
  it('is an R type by substitution with the corrected amounts, chained after the original', async () => {
    const now = new Date('2026-12-02T10:00:00+01:00');
    // Test mode: the sample practice's placeholder NIF is refused by a record that will be sent.
    const first = await registerInvoices({ ...initialVerifactuState, mode: 'test' }, [lucia], settings, now);
    const edits = { ...editsOf(lucia), billTo: { ...lucia.billTo, name: 'Lucía F. O.' } };
    const r = buildRectification(lucia, edits, 'data', sampleInvoices, settings, '2026-12-02');
    const second = await registerInvoices(first.state, [r], settings, now);
    const record = second.state.records.at(-1)!;
    expect(record).toMatchObject({
      tipo: 'alta',
      TipoFactura: 'R4',
      TipoRectificativa: 'S',
      FacturasRectificadas: [{ NumSerieFactura: lucia.number, FechaExpedicionFactura: '30-11-2026' }],
      ImporteRectificacion: { BaseRectificada: (lucia.totalCents / 100).toFixed(2), CuotaRectificada: '0.00' },
    });
    const xml = regFactuXml(submissions(second.state.records)[0]);
    // XSD order: TipoFactura, TipoRectificativa, FacturasRectificadas, ImporteRectificacion, then DescripcionOperacion.
    const order = ['<sf:TipoRectificativa>S<', '<sf:FacturasRectificadas>', '<sf:ImporteRectificacion>', '<sf:BaseRectificada>', '<sf:CuotaRectificada>0.00<'].map((tag) => xml.lastIndexOf(tag));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(xml.lastIndexOf('<sf:ImporteRectificacion>')).toBeLessThan(xml.lastIndexOf('<sf:DescripcionOperacion>'));
  });

  it('of a rate-only correction is an R1 whose amounts are the invoice total, the retention staying out of it', async () => {
    const now = new Date('2026-12-02T10:00:00+01:00');
    const first = await registerInvoices({ ...initialVerifactuState, mode: 'test' }, [clinicInvoice], settings, now);
    const r = buildRectification(clinicInvoice, { ...editsOf(clinicInvoice), retentionPercent: 7 }, 'amount', sampleInvoices, settings, '2026-12-02');
    const record = (await registerInvoices(first.state, [r], settings, now)).state.records.at(-1)!;
    expect(record).toMatchObject({ TipoFactura: 'R1', ImporteTotal: '1800.00', ImporteRectificacion: { BaseRectificada: '1800.00', CuotaRectificada: '0.00' } });
  });
});
