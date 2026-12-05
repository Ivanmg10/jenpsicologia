import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { Patient } from '../../domain/types';
import { initialVerifactuState } from '../../domain/verifactu';
import { novemberSessions, samplePatients, sampleSettings } from '../../sample';
import type { AppData } from '../../store';

// Cerrar noviembre on 2 December with two patients missing their document: Clara a DNI, Raúl a passport whose number she
// has not typed yet. Invented patients only.

const raul = samplePatients.find((p) => p.id === 'raul')!;
const patients: Patient[] = samplePatients.map((p) => (p.id === 'raul' ? { ...raul, dni: null, foreignId: { type: '03', country: 'FR' } } : p));
const data = { version: 1, patients, sessions: novemberSessions, tasks: [], invoices: [], settings: sampleSettings, verifactu: initialVerifactuState, ui: { discreet: false } } as unknown as AppData;
vi.mock('../../store', async (original) => ({ ...(await original<typeof import('../../store')>()), useData: <T,>(select: (d: AppData) => T) => select(data), getData: () => data }));

vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date('2026-12-02T10:00:00'));
afterAll(() => vi.useRealTimers());

const { CerrarMes } = await import('./CerrarMes');
const html = renderToStaticMarkup(
  <MemoryRouter initialEntries={['/facturas/cerrar/2026-11']}>
    <Routes>
      <Route path="/facturas/cerrar/:month" element={<CerrarMes />} />
    </Routes>
  </MemoryRouter>,
);
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/** The quick fix of one patient's row. */
const fixOf = (id: string) => html.slice(html.indexOf(`for="dni-${id}"`) - 200, html.indexOf(`id="dni-${id}"`));

describe('Cerrar mes > Revisar, a missing document', () => {
  it("asks for the patient's own kind of document there, with its country, and names it so", () => {
    const fix = fixOf('raul');
    expect(fix).toContain('Falta el documento');
    expect(fix).toMatch(/<option value="03" selected="">Pasaporte<\/option>/);
    expect(fix).toMatch(/aria-label="País que lo expide"/);
    expect(fix).toMatch(/<option value="FR" selected="">Francia<\/option>/);
  });

  it('still asks for a DNI where that is the kind, and offers the others', () => {
    const fix = fixOf('clara');
    expect(fix).toContain('Falta DNI');
    expect(fix).toMatch(/<option value="dni" selected="">DNI o NIE<\/option>/);
    expect(fix).toContain('<option value="03">Pasaporte</option>');
    expect(fix).not.toContain('País que lo expide');
  });

  it('counts them as documents once one is not a DNI', () => {
    expect(text).toContain('Faltan 2 documentos');
    expect(text).not.toContain('Faltan 2 DNI');
  });
});
