import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Session } from '../../domain/types';
import { samplePatients, sampleSettings } from '../../sample';

// Informes and charged no-shows on the screens that show sessions, drawn with an invented practice (the store mocked).

const store = vi.hoisted(() => ({ data: null as unknown }));
// Google is not connected here: no calendar entries.
vi.mock('../../connectors/calendar', () => ({ useCalendarEvents: () => ({ all: [], events: [], hidden: [], hide: async () => {}, unhide: async () => {} }) }));
vi.mock('../../store', () => ({ useData: (select: (data: unknown) => unknown) => select(store.data), actions: {}, newId: () => 'nuevo', getData: () => store.data }));

const session = (patch: Partial<Session>): Session => ({
  id: 's', patientId: 'pablo', date: '2026-11-17', time: '10:00', modality: 'inPerson', priceCents: 5000, status: 'done', payment: null, source: 'panel', ...patch,
});
const informe = session({ id: 'inf', patientId: 'lucia', kind: 'report', date: '2026-11-18', time: '', modality: 'online', priceCents: 15_000, note: 'Para el colegio' });
const sessions = [
  session({}),
  informe,
  session({ id: 'ns', patientId: 'marta', date: '2026-11-19', status: 'noShow' }),
  session({ id: 'nsb', patientId: 'marta', date: '2026-11-20', status: 'noShow', noShowBillable: true }),
];
store.data = { sessions, patients: samplePatients, settings: { ...sampleSettings, prices: { ...sampleSettings.prices, report: 15_000 } }, ui: { discreet: false }, invoices: [] };

const { Sesiones } = await import('./Sesiones');
const { SessionEditor } = await import('./SessionEditor');
const { NewSession } = await import('./NewSession');
const at = (url: string, node: React.ReactNode) => renderToStaticMarkup(<MemoryRouter initialEntries={[url]}>{node}</MemoryRouter>);
const lucia = samplePatients.find((p) => p.id === 'lucia')!.name;
const pablo = samplePatients.find((p) => p.id === 'pablo')!.name;

describe('Sesiones with an informe', () => {
  it('lists it in the month with an Informe chip and no time, and counts it apart from the sessions', () => {
    const html = at('/sesiones?mes=2026-11', <Sesiones />);
    const row = html.slice(html.indexOf(lucia) - 400, html.indexOf(lucia) + 600);
    expect(row).toContain('>Informe</span>');
    expect(row).not.toContain('Sin hora');
    // The billed sessions (an unbilled no-show counts for nothing) and the informe apart; its 150 € in the total.
    expect(html).toContain('<td class="px-3">2 sesiones · 1 informe</td>');
    expect(html.replace(/\s/g, ' ')).toContain('Cobrado 0 € · Pendiente 250 €');
  });

  it('leaves it out of the week grid', () => {
    const html = at('/sesiones?vista=semana&semana=2026-11-16', <Sesiones />);
    expect(html).toContain(pablo);
    expect(html).not.toContain(lucia);
    expect(html).not.toContain('Sin hora');
  });
});

describe('the session sheet', () => {
  it('shows an informe as one: its payment, date, price and note, and no Hecha, No acude, time or origin', () => {
    const html = at('/sesiones', <SessionEditor sessionId="inf" onClose={() => {}} />);
    expect(html).toContain('Informe · ');
    expect(html).toContain('Cobro');
    expect(html).toContain('Borrar informe');
    expect(html).toContain('value="Para el colegio"');
    for (const absent of ['Hecha', 'No acude', 'Hora', 'Origen', 'Quitar registro', 'Borrar sesión']) expect(html).not.toContain(absent);
  });

  it('offers to charge a no-show, and takes its payment once she does', () => {
    const free = at('/sesiones', <SessionEditor sessionId="ns" onClose={() => {}} />);
    expect(free).toContain('Se cobra igualmente (no avisó a tiempo)');
    expect(free).toContain('aria-checked="false"');
    expect(free).not.toContain('Cobro');
    const charged = at('/sesiones', <SessionEditor sessionId="nsb" onClose={() => {}} />);
    expect(charged).toContain('aria-checked="true"');
    expect(charged).toContain('Cobro');
    expect(at('/sesiones', <SessionEditor sessionId="s" onClose={() => {}} />)).not.toContain('Se cobra igualmente');
  });
});

describe('Nueva sesión', () => {
  it('records an informe: patient, date, her informe price and a private note, nothing of an appointment', () => {
    const html = at('/sesiones/nueva?paciente=lucia&tipo=informe', <NewSession />);
    expect(html).toContain('Nuevo informe');
    expect(html).toContain('value="150"');
    expect(html).toContain('Nunca sale en facturas');
    for (const absent of ['Hora', 'Modalidad', 'Repetir cada semana', 'Origen']) expect(html).not.toContain(absent);
  });

  it('starts as a session, with Informe one tap away', () => {
    const html = at('/sesiones/nueva?paciente=lucia', <NewSession />);
    expect(html).toContain('Nueva sesión');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Sesión</);
    expect(html).toContain('>Informe</button>');
    expect(html).toContain('Hora');
  });
});
