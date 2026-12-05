import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { initialVerifactuState } from '../../domain/verifactu';
import { novemberSessions, samplePatients, sampleSettings } from '../../sample';
import type { AppData } from '../../store';
import { earlyCloseText } from './billing';

// Cerrar noviembre on the 10th, every session she has entered so far already held: the month could close, but only if
// she says so knowing what it means. Invented patients only.

const patients = samplePatients.map((p, i) => (p.dni || p.tutor ? p : { ...p, dni: ['12345678Z', '00000000T'][i % 2] }));
const sessions = novemberSessions.filter((s) => s.date < '2026-11-10').map((s) => (s.status === 'upcoming' ? { ...s, status: 'done' as const } : s));
const data = { version: 1, patients, sessions, tasks: [], invoices: [], settings: sampleSettings, verifactu: initialVerifactuState, ui: { discreet: false } } as unknown as AppData;
vi.mock('../../store', async (original) => ({ ...(await original<typeof import('../../store')>()), useData: <T,>(select: (d: AppData) => T) => select(data), getData: () => data }));

vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date('2026-11-10T10:00:00'));
afterAll(() => vi.useRealTimers());

const { CerrarMes } = await import('./CerrarMes');
const render = () =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={['/facturas/cerrar/2026-11']}>
      <Routes>
        <Route path="/facturas/cerrar/:month" element={<CerrarMes />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Cerrar mes before the last day', () => {
  it('says plainly that it bills only the sessions held so far, and that a later one gets a second invoice', () => {
    expect(render()).toContain(earlyCloseText('2026-11'));
    expect(earlyCloseText('2026-11')).toContain('solo las sesiones hechas hasta hoy');
    expect(earlyCloseText('2026-11')).toContain('segunda factura a final de mes');
  });
});
