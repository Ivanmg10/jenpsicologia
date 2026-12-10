import { describe, expect, it } from 'vitest';
import { templatePresets } from '../domain/template';
import { sampleSettings } from '../sample';
import { latestOnly, previewInvoice } from './preview';

describe('previewInvoice', () => {
  const template = { ...templatePresets['su-diseno'], concepts: { online: 'Terapia online', inPerson: 'Terapia en consulta' } };
  const { invoice: own } = previewInvoice(sampleSettings, { template: { ...template, concepts: { ...template.concepts, report: 'Informe clínico' } }, legalText: '' }, new Date(2026, 10, 24));
  const { invoice, sessions } = previewInvoice(sampleSettings, { template, legalText: 'Exento.' }, new Date(2026, 10, 24));

  it('is her next invoice, dated the last day of this month, with her details, notes and design', () => {
    expect(invoice).toMatchObject({ number: '2026-108', date: '2026-11-30', issuer: sampleSettings.fiscal, legalText: 'Exento.', template });
  });

  it('bills an invented patient with an address, for three online sessions, one in person and an informe', () => {
    expect(invoice.billTo).toEqual({ name: 'Lucía Fernández Ortega', taxId: '11111111H', address: 'Calle de la Gloria, 12', postalCode: '30003', city: 'Murcia', province: 'Murcia', phone: '600 123 456' });
    expect(invoice.lines.map((l) => l.description)).toEqual(['Terapia online', 'Terapia online', 'Terapia online', 'Terapia en consulta', 'Informe psicológico']);
    expect(invoice.totalCents).toBe(32_000);
    expect(sessions.every((s) => s.payment === 'transfer' && s.date.startsWith('2026-11'))).toBe(true);
  });

  it('shows the informe line as she words it, and the default for a design saved before informes', () => {
    expect(own.lines.at(-1)).toMatchObject({ description: 'Informe clínico', quantity: 1, unitCents: 9000 });
    expect(invoice.lines.at(-1)?.description).toBe('Informe psicológico');
  });

  it('follows her numbering format', () => {
    const numbering = { prefix: '', includeYear: true, shortYear: true, digits: 3, yearlyReset: true, last: { year: 2026, sequence: 77 } };
    expect(previewInvoice({ ...sampleSettings, numbering }, { template, legalText: '' }, new Date(2026, 10, 24)).invoice.number).toBe('26-078');
  });
});

describe('latestOnly', () => {
  it('runs one job at a time and, of those asked meanwhile, only the newest', async () => {
    const ran: string[] = [];
    let release = () => {};
    const schedule = latestOnly();
    schedule(() => new Promise<void>((resolve) => ((release = resolve), ran.push('a'))));
    schedule(async () => void ran.push('b'));
    schedule(async () => void ran.push('c'));
    expect(ran).toEqual(['a']);
    release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ran).toEqual(['a', 'c']);
  });
});
