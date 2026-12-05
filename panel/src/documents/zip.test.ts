import { builtInPaymentMethods } from '../domain/labels';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { percentOf } from '../domain/clinic';
import type { Invoice, Session } from '../domain/types';
import { novemberSessions } from '../sample';
import { buildInvoicePdf } from './pdf';
import { sampleInvoices, testAssets } from './fixtures';
import { invoiceFileName, summaryCsv, zipInvoices } from './zip';

const sessions = new Map<string, Session>(novemberSessions.map((s) => [s.id, s]));

describe('zipInvoices', () => {
  it('holds one PDF per invoice and the summary', async () => {
    const three = sampleInvoices.slice(0, 3);
    const pdfs = await Promise.all(three.map(async (invoice) => ({ invoice, bytes: await buildInvoicePdf(invoice, testAssets, { payment: null, qr: null }) })));
    const files = unzipSync(zipInvoices(pdfs, summaryCsv(three, three, sessions, builtInPaymentMethods)));
    expect(Object.keys(files).sort()).toEqual(['Factura 2026-108.pdf', 'Factura 2026-109.pdf', 'Factura 2026-110.pdf', 'Resumen.csv']);
    expect(strFromU8(files['Factura 2026-108.pdf'].slice(0, 5))).toBe('%PDF-');
    expect(files['Factura 2026-108.pdf']).toEqual(pdfs[0].bytes);
  });

  it('leaves the summary out unless asked', () => {
    expect(Object.keys(unzipSync(zipInvoices([], null)))).toEqual([]);
  });
});

describe('summaryCsv', () => {
  const rows = (csv: string) => csv.replace(/^\uFEFF/, '').trimEnd().split('\r\n');

  it('lists each invoice for the asesora with base, retention, total to pay and payment, then the totals', () => {
    const csv = summaryCsv(sampleInvoices, sampleInvoices, sessions, builtInPaymentMethods);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = rows(csv);
    expect(lines[0]).toBe('Nº;Fecha;Cliente;NIF;Base imponible;Retención IRPF;Total a pagar;Cobro;Nota');
    expect(lines[1]).toBe('2026-108;30/11/2026;Lucía Fernández Ortega;11111111H;300,00;0,00;300,00;Pendiente;');
    expect(lines[3]).toBe('2026-110;30/11/2026;Marta Gil Navarro;33333333P;60,00;0,00;60,00;Bizum;');
    // The minor's invoice goes to the tutor.
    expect(lines.find((l) => l.startsWith('2026-111'))).toContain(';Ana Lozano Prats;44444444A;');
    expect(lines.at(-1)).toBe('Total;;;;2105,00;0,00;2105,00;;');
  });

  // The reviewer's case: clinic 26-088 (402,00 at 15%) replaced by R26-001 (438,00) in the same quarter.
  const clinicOf = (number: string, date: string, base: number, extra: Partial<Invoice> = {}): Invoice => ({
    ...sampleInvoices[0],
    kind: 'clinic',
    patientId: null,
    number,
    date,
    billTo: { name: 'Clínica de ejemplo', taxId: 'B00000000', address: 'Avenida Inventada, 3' },
    lines: [{ description: 'Básica', quantity: base / 3600, unitCents: 3600, amountCents: base }],
    totalCents: base,
    retention: { percent: 15, amountCents: percentOf(base, 15) },
    ...extra,
  });
  const original = clinicOf('26-088', '2026-11-30', 39_600);
  const corrected = { number: '26-088', date: '2026-11-30', baseCents: 39_600, taxCents: 0 };
  const replacement = clinicOf('R26-001', '2026-12-09', 43_200, { series: 'rectification', corrects: '26-088', rectification: { type: 'R1', reason: 'Modificación del importe de la operación', corrected } });

  it("gives the clinic's invoice its retention, for her quarterly return", () => {
    const lines = rows(summaryCsv([sampleInvoices[0], original], [sampleInvoices[0], original], sessions, builtInPaymentMethods));
    expect(lines[2]).toBe('26-088;30/11/2026;Clínica de ejemplo;B00000000;396,00;59,40;336,60;;');
    expect(lines.at(-1)).toBe('Total;;;;696,00;59,40;636,60;;');
  });

  it('counts an invoice replaced in the same quarter once, through its rectificativa, and says so (modelo 130)', () => {
    const all = [original, replacement];
    const lines = rows(summaryCsv(all, all, sessions, builtInPaymentMethods));
    expect(lines.slice(1)).toEqual([
      '26-088;30/11/2026;Clínica de ejemplo;B00000000;396,00;59,40;336,60;;Sustituida por la R26-001: no suma',
      'R26-001;09/12/2026;Clínica de ejemplo;B00000000;432,00;64,80;367,20;;Sustituye a la 26-088',
      'Total;;;;432,00;64,80;367,20;;',
    ]);
  });

  it('takes back, in the quarter of its rectificativa, an invoice its own quarter already counted', () => {
    const september = { ...original, date: '2026-09-30', month: '2026-09' };
    const all = [september, replacement];
    const third = rows(summaryCsv([september], all, sessions, builtInPaymentMethods));
    expect(third.at(-1)).toBe('Total;;;;396,00;59,40;336,60;;');
    const fourth = rows(summaryCsv([replacement], all, sessions, builtInPaymentMethods));
    expect(fourth.slice(1)).toEqual([
      'R26-001;09/12/2026;Clínica de ejemplo;B00000000;432,00;64,80;367,20;;Sustituye a la 26-088',
      '26-088;30/09/2026;Clínica de ejemplo;B00000000;-396,00;-59,40;-336,60;;Sustituida por la R26-001: resta lo que sumó en su trimestre',
      'Total;;;;36,00;5,40;30,60;;',
    ]);
  });

  it('quotes a value with a semicolon or quotes', () => {
    const odd = { ...sampleInvoices[0], billTo: { ...sampleInvoices[0].billTo, name: 'Ana "La"; Pérez' } };
    expect(rows(summaryCsv([odd], [odd], sessions, builtInPaymentMethods))[1]).toContain(';"Ana ""La""; Pérez";');
  });
});

describe('invoiceFileName', () => {
  it('keeps the number and drops characters a file name cannot hold', () => {
    expect(invoiceFileName({ number: '2026-108' })).toBe('Factura 2026-108.pdf');
    expect(invoiceFileName({ number: 'F/2026:1' })).toBe('Factura F-2026-1.pdf');
  });
});
