import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Patient, Session } from '../../domain/types';
import { samplePatients, sampleSettings } from '../../sample';
import type { AppData } from '../../store';

// Pacientes with one patient in follow-up, rendered from a URL as she would open it. Invented patients only.

const patients: Patient[] = samplePatients.map((p) => (p.id === 'elena' ? { ...p, status: 'followUp' } : p));
const session = (patientId: string, date: string): Session => ({ id: `${patientId}-${date}`, patientId, date, time: '10:00', modality: 'online', priceCents: 6000, status: 'done', payment: 'cash', source: 'panel' });
// Raúl arrived last, Elena first: their first sessions say so, whatever their numbers.
const sessions = [session('raul', '2026-11-23'), session('elena', '2024-11-04'), session('lucia', '2025-03-03')];
const data = { version: 1, patients, sessions, tasks: [], invoices: [], settings: sampleSettings, ui: { discreet: false } } as unknown as AppData;
const store = { data };
vi.mock('../../store', async (original) => ({ ...(await original<typeof import('../../store')>()), useData: <T,>(select: (d: AppData) => T) => select(store.data) }));

const { Pacientes } = await import('./Pacientes');
const render = (url: string) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[url]}>
      <Pacientes />
    </MemoryRouter>,
  );
/** Patient ids in the order the desktop table lists them. */
const order = (html: string) => [...html.matchAll(/<a title="[^"]*" class="max-w-\[18rem\][^"]*" href="\/pacientes\/([^"]+)"/g)].map((m) => m[1]);

afterEach(() => {
  store.data = data;
});

describe('Pacientes', () => {
  it('offers Seguimiento between Activos and Fin de tratamiento, and lists its patients', () => {
    const html = render('/pacientes?filtro=seguimiento');
    expect(html).toMatch(/Activos · 10.*Seguimiento · 1.*Fin de tratamiento · 1.*Todos · 12/s);
    expect(order(html)).toEqual(['elena']);
    expect(order(render('/pacientes')).includes('elena')).toBe(false);
    expect(render('/pacientes?filtro=todos')).toContain('>Seguimiento</span>');
  });

  it('sorts by name by default, and by arrival from the URL, either way', () => {
    const byName = order(render('/pacientes?filtro=todos'));
    expect(byName).toEqual([...byName].sort((a, b) => patients.find((p) => p.id === a)!.name.localeCompare(patients.find((p) => p.id === b)!.name, 'es')));
    const oldest = order(render('/pacientes?filtro=todos&orden=antiguos'));
    expect(oldest.slice(0, 2)).toEqual(['elena', 'lucia']);
    expect(order(render('/pacientes?filtro=todos&orden=recientes'))).toEqual([...oldest].reverse());
    expect(render('/pacientes?orden=recientes')).toContain('Más recientes');
    expect(render('/pacientes?orden=antiguos')).toContain('Más antiguos');
    expect(render('/pacientes')).not.toContain('Más recientes');
  });

  it('with no patients yet, says so and offers the first one and Notion, with no bare table', () => {
    store.data = { ...data, patients: [], sessions: [] };
    const html = render('/pacientes');
    expect(html).toContain('Aún no tienes pacientes');
    expect(html).toMatch(/<button[^>]*>.*Nuevo paciente<\/button>/s);
    expect(html).toContain('href="/ajustes/conexiones/notion"');
    expect(html).not.toContain('<table');
  });

  it('names the list that is empty instead of a header with no rows', () => {
    store.data = { ...data, patients: patients.filter((p) => p.status !== 'followUp') };
    const html = render('/pacientes?filtro=seguimiento');
    expect(html).toContain('Ningún paciente en Seguimiento');
    expect(html).not.toContain('<table');
    expect(render('/pacientes?filtro=archivados')).toContain('Ningún paciente archivado');
  });

  it('opens Nuevo paciente at once from ?nuevo, where Bienvenida sends her', () => {
    expect(render('/pacientes?nuevo=1')).toContain('id="np-t"');
    // Primera sesión, empty and optional; no min or max, whose browser messages would come before hers, in English.
    expect(render('/pacientes?nuevo=1')).toMatch(/<label for="np-primera"[^>]*><span[^>]*>Primera sesión<\/span><input id="np-primera"[^>]*type="date"[^>]*value=""/);
    expect(render('/pacientes?nuevo=1')).not.toMatch(/<input id="np-primera"[^>]*(max|min)=/);
    expect(render('/pacientes')).not.toContain('id="np-t"');
  });

  it('lists under Sin documento exactly the current patients Hoy counts as missing one', async () => {
    const { todo } = await import('../hoy/todo');
    const counted = todo(patients, sessions, [], '2026-11-29').missingDni.map((p) => p.id);
    const html = render('/pacientes?filtro=sindocumento');
    expect(counted.length).toBeGreaterThan(1);
    expect(order(html).sort()).toEqual([...counted].sort());
    expect(html).toContain(`Sin documento · ${counted.length}`);
  });
});
