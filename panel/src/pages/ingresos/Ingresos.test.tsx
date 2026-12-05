import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { Session } from '../../domain/types';
import { samplePatients, sampleSettings } from '../../sample';
import type { AppData } from '../../store';
import { invoiceOf, sampleInvoices } from '../../documents/fixtures';
import { buildRectification } from '../../domain/rectify';
import { yearSeries } from './chart';

// Ingresos on 29 November 2026 with sessions back to 2024. Invented patients only.

const session = (id: string, date: string, over: Partial<Session> = {}): Session => ({
  id, patientId: 'lucia', date, time: '10:00', modality: 'online', priceCents: 6000, status: 'done', payment: 'cash', source: 'panel', ...over,
});
const sessions = [session('a', '2024-05-06'), session('b', '2025-03-03'), session('c', '2025-03-10', { payment: null }), session('d', '2026-11-23')];
const data = { version: 1, patients: samplePatients, sessions, tasks: [], invoices: [], settings: sampleSettings, ui: { discreet: false } } as unknown as AppData;
vi.mock('../../store', async (original) => ({ ...(await original<typeof import('../../store')>()), useData: <T,>(select: (d: AppData) => T) => select(data) }));

vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date('2026-11-29T10:00:00'));
afterAll(() => vi.useRealTimers());

const { Ingresos } = await import('./Ingresos');
const render = (url: string) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[url]}>
      <Ingresos />
    </MemoryRouter>,
  );
const years = (html: string) => [...html.matchAll(/<option value="(\d{4})"( selected="")?>/g)].map((m) => (m[2] ? `[${m[1]}]` : m[1]));

describe('Ingresos, year picker', () => {
  it('offers every year with data and this one, kept in the URL', () => {
    expect(years(render('/ingresos'))).toEqual(['[2026]', '2025', '2024']);
    expect(years(render('/ingresos?anio=2024'))).toEqual(['2026', '2025', '[2024]']);
    expect(years(render('/ingresos?anio=1999'))).toEqual(['[2026]', '2025', '2024']);
  });

  it('charts the year picked, month by month', () => {
    const march = yearSeries(sessions, '2025').find((m) => m.month === '2025-03');
    expect(march).toEqual({ month: '2025-03', paid: 6000, expected: 12_000 });
    expect(yearSeries(sessions, '2025').map((m) => m.month)).toEqual(Array.from({ length: 12 }, (_, i) => `2025-${String(i + 1).padStart(2, '0')}`));
  });

  it("lists each series' numbers apart in the quarter for the accountant, never one range across them", () => {
    const last = sampleInvoices.at(-1)!;
    const settings = { ...sampleSettings, numbering: { ...sampleSettings.numbering, last: { year: last.year, sequence: last.sequence } } };
    const lucia = invoiceOf('lucia');
    const r = buildRectification(lucia, { billTo: { ...lucia.billTo, name: 'Lucía F. Ortega' }, lines: lucia.lines, retentionPercent: 0 }, 'data', sampleInvoices, settings, '2026-11-30');
    (data as { invoices: unknown[] }).invoices = [...sampleInvoices, r];
    const html = render('/ingresos');
    (data as { invoices: unknown[] }).invoices = [];
    const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(plain).toContain(`${sampleInvoices[0].number} a ${last.number} · ${r.number}`);
    expect(plain).not.toContain(`${sampleInvoices[0].number} a ${r.number}`);
  });

  it('says a month still to invoice closes on its last day, or earlier only if she confirms', () => {
    const plain = render('/ingresos').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(plain).toMatch(/Noviembre 1 factura · 60\s€ el 30\/11, o antes si lo confirmas/);
    expect(plain).toContain('Octubre el 31/10 ');
    expect(plain).toContain('Diciembre el 31/12 ');
  });
});
