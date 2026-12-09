import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { Session } from '../../domain/types';
import { samplePatients, sampleSettings } from '../../sample';
import type { AppData } from '../../store';
import { invoiceOf, sampleInvoices } from '../../documents/fixtures';
import { buildRectification } from '../../domain/rectify';
import { inYear, withMonth, yearSeries } from './chart';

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
  it("offers every year with data and this one, on the picked month's year, whatever ?anio says", () => {
    expect(years(render('/ingresos'))).toEqual(['[2026]', '2025', '2024']);
    expect(years(render('/ingresos?mes=2024-05'))).toEqual(['2026', '2025', '[2024]']);
    expect(years(render('/ingresos?anio=2024'))).toEqual(['[2026]', '2025', '2024']);
    const html = render('/ingresos?mes=2026-03&anio=2025');
    expect(years(html)).toEqual(['[2026]', '2025', '2024']);
    expect(selectedBars(html)).toEqual(['marzo de 2026']);
  });

  it('opens the same month of a year picked in the chart', () => {
    expect(inYear('2026-03', '2025')).toBe('2025-03');
    expect(inYear('2026-12', '2024')).toBe('2024-12');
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

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
/** A month's bar in the year chart, by the start of its label ("noviembre de 2026"). */
const bar = (html: string, month: string) => [...html.matchAll(/<a [^>]*>/g)].map((m) => m[0].replace(/\u00a0/g, ' ')).find((a) => a.includes(`aria-label="Ver ${month}:`));
const href = (a: string | undefined) => a?.match(/href="([^"]+)"/)?.[1].replace(/&amp;/g, '&');
const arrow = (html: string, label: string) => html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0];
const selectedBars = (html: string) => [...html.matchAll(/<a [^>]*aria-current="true"[^>]*aria-label="Ver ([^:]+):/g)].map((m) => m[1]);

describe('Ingresos, the month picked', () => {
  it('opens this month by default, and the month in the URL with its year in the chart', () => {
    const now = render('/ingresos');
    expect(plain(now)).toContain('Noviembre 2026');
    expect(plain(now)).toContain('Cobrado 60 € hasta hoy');
    expect(selectedBars(now)).toEqual(['noviembre de 2026']);

    const march = render('/ingresos?mes=2025-03');
    expect(plain(march)).toContain('Marzo 2025');
    expect(plain(march)).toContain('Cobrado 60 € en marzo de 2025');
    expect(plain(march)).toContain('Pendiente 60 € 1 sesión');
    expect(plain(march)).toContain('Total 120 € 2 sesiones en marzo de 2025');
    expect(plain(march)).not.toContain('hasta hoy');
    expect(years(march)).toEqual(['2026', '[2025]', '2024']);
    expect(selectedBars(march)).toEqual(['marzo de 2025']);
  });

  it('opens the month whose bar she taps, with its figures in its label, and moves the chart to its year', () => {
    const html = render('/ingresos?mes=2025-01');
    const march = bar(html, 'marzo de 2025');
    expect(march).toContain('aria-label="Ver marzo de 2025: 60 € cobrados de 120 €"');
    expect(bar(html, 'mayo de 2025')).toContain('aria-label="Ver mayo de 2025: 0 € cobrados"');
    expect(href(march)).toBe('/ingresos?mes=2025-03');
    const opened = render(href(march)!);
    expect(selectedBars(opened)).toEqual(['marzo de 2025']);
    expect(plain(opened)).toContain('Cobrado 60 € en marzo de 2025');
    // The arrows and the month field pick a month the same way; the chart's year comes from it, so a stale ?anio goes.
    expect(withMonth(new URLSearchParams('anio=2026&mes=2026-01&otro=1'), '2025-12').toString()).toBe('mes=2025-12&otro=1');
  });

  it('shows what is expected in a month still to come, with nothing pending yet', () => {
    const text = plain(render('/ingresos?mes=2026-12'));
    expect(text).toContain('Diciembre 2026');
    expect(text).toContain('Cobrado 0 € en diciembre');
    expect(text).toContain('Previsto 0 € 0 sesiones en diciembre');
    expect(text).not.toMatch(/Pendiente [\d.]+ € \d+ sesi/);
  });

  it('opens this month for a month that is not one, or outside the calendar', () => {
    for (const mes of ['2026-13', '2026-1', '1850-01', '3000-01', 'hola', '']) {
      const html = render(`/ingresos?mes=${mes}`);
      expect(plain(html)).toContain('Cobrado 60 € hasta hoy');
      expect(selectedBars(html)).toEqual(['noviembre de 2026']);
    }
  });

  it("stops the arrows at the calendar's first and last month, never writing one it cannot open", () => {
    expect(arrow(render('/ingresos?mes=1900-01'), 'Mes anterior')).toContain('disabled=""');
    expect(arrow(render('/ingresos?mes=1900-01'), 'Mes siguiente')).not.toContain('disabled=""');
    expect(arrow(render('/ingresos?mes=2999-12'), 'Mes siguiente')).toContain('disabled=""');
    expect(arrow(render('/ingresos?mes=2999-12'), 'Mes anterior')).not.toContain('disabled=""');
  });

  it("links to the month's sessions", () => {
    expect(render('/ingresos')).toMatch(/<a [^>]*href="\/sesiones\?mes=2026-11"[^>]*>Ver sesiones de noviembre/);
    expect(render('/ingresos?mes=2025-03')).toMatch(/<a [^>]*href="\/sesiones\?mes=2025-03"[^>]*>Ver sesiones de marzo de 2025/);
  });

  it('breaks the month down by type and, when any was not booked directly, by origin', () => {
    expect(plain(render('/ingresos'))).toContain('Por tipo Presencial 0 sesiones 0 € Online 1 sesión 60 €');
    expect(render('/ingresos')).not.toContain('Por origen');
    const before = data.sessions;
    (data as { sessions: Session[] }).sessions = [
      ...sessions,
      session('e', '2026-11-24', { modality: 'inPerson', origin: 'doctoralia' }),
      session('f', '2026-11-25', { kind: 'report', time: '', priceCents: 15_000, payment: null }),
      session('g', '2026-11-26', { status: 'noShow', noShowBillable: true, payment: null }),
      session('h', '2026-11-27', { status: 'noShow', origin: 'doctoralia' }),
    ];
    const text = plain(render('/ingresos'));
    (data as { sessions: Session[] }).sessions = before;
    expect(text).toContain('Por tipo Presencial 1 sesión 60 € Online 1 sesión 60 € Informes 1 informe 150 € Ausencias cobradas 1 sesión 60 €');
    expect(text).toContain('Por origen Directa 2 sesiones · 1 informe 270 € Doctoralia 1 sesión 60 €');
  });
});
