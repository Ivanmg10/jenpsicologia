import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { Session } from '../../domain/types';
import { samplePatients, sampleSettings } from '../../sample';
import type { AppData } from '../../store';

// Lucía's file with sessions in 2024 and 2025 and this year, on 29 November 2026. Invented patients only.

const session = (id: string, date: string, over: Partial<Session> = {}): Session => ({
  id, patientId: 'lucia', date, time: '10:00', modality: 'online', priceCents: 6000, status: 'done', payment: 'cash', source: 'panel', ...over,
});
const sessions = [
  session('l-2024', '2024-05-06'),
  session('l-2025-a', '2025-03-03'),
  session('l-2025-b', '2025-03-10', { payment: null }),
  session('l-2026', '2026-11-23'),
  // Another patient's year is not hers to pick.
  { ...session('p-2023', '2023-02-01'), patientId: 'pablo' },
];
const data = { version: 1, patients: samplePatients, sessions, tasks: [], invoices: [], settings: sampleSettings, ui: { discreet: false } } as unknown as AppData;
// Her documents read the network state and the storage bucket, neither of which this render has.
vi.mock('./Documentos', async (original) => ({ ...(await original<typeof import('./Documentos')>()), Documents: () => null }));
vi.mock('../../store', async (original) => ({ ...(await original<typeof import('../../store')>()), useData: <T,>(select: (d: AppData) => T) => select(data) }));

vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date('2026-11-29T10:00:00'));
afterAll(() => vi.useRealTimers());

const { Paciente } = await import('./Paciente');
const render = (url: string) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/pacientes/:id" element={<Paciente />} />
      </Routes>
    </MemoryRouter>,
  );
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const years = (html: string) => [...html.matchAll(/<option value="(\d{4})"( selected="")?>/g)].map((m) => (m[2] ? `[${m[1]}]` : m[1]));

describe('Paciente, Datos', () => {
  it('shows since when as Pacientes orders by it: the earlier of her Primera sesión and her first session', () => {
    expect(text(render('/pacientes/raul'))).toContain('Desde 23 de noviembre de 2026');
    // Lucía's file says March 2025, but she has a session from May 2024.
    expect(text(render('/pacientes/lucia'))).toContain('Desde 6 de mayo de 2024');
    // A month alone from an older import, with no session in it.
    expect(text(render('/pacientes/daniel'))).toContain('Desde Junio 2026');
  });

  it('notes, in the form, a Primera sesión after a session she already has', async () => {
    const { PatientFields } = await import('./PatientFields');
    const { draftOf } = await import('./patients');
    const lucia = samplePatients.find((p) => p.id === 'lucia')!;
    const form = (since: string) =>
      text(renderToStaticMarkup(<PatientFields idPrefix="ed" draft={{ ...draftOf(lucia), since }} onChange={() => {}} errors={{}} prices={sampleSettings.prices} firstSession="2024-05-06" />));
    expect(form('2025-03-04')).toContain('Tiene sesiones desde el 06/05/2024; para el orden cuenta la primera.');
    expect(form('2024-05-01')).not.toContain('Tiene sesiones desde');
  });
});

describe('Paciente, year picker', () => {
  it('offers every year with her sessions and this one, newest first, this year by default', () => {
    const html = render('/pacientes/lucia');
    expect(years(html)).toEqual(['[2026]', '2025', '2024']);
    expect(text(html)).toContain('Facturas de 2026');
  });

  it('opens the year in the URL: its sessions by month, its totals and its invoices', () => {
    const plain = text(render('/pacientes/lucia?anio=2025'));
    expect(years(render('/pacientes/lucia?anio=2025'))).toEqual(['2026', '[2025]', '2024']);
    expect(plain).toContain('2 sesiones · 120 €');
    expect(plain).toContain('Pendiente 60 €');
    expect(plain).toContain('Facturas de 2025');
    expect(render('/pacientes/lucia?anio=2025')).toContain('href="/sesiones?mes=2025-03"');
  });

  it('opens this year for a year with nothing of hers, or anything else in the URL', () => {
    for (const url of ['/pacientes/lucia?anio=2023', '/pacientes/lucia?anio=hola']) expect(years(render(url))).toEqual(['[2026]', '2025', '2024']);
  });
});
