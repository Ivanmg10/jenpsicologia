import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Session, Task } from '../../domain/types';
import { todayIso } from '../../format';
import { samplePatients, sampleSettings } from '../../sample';
import { addDays } from '../sesiones/schedule';

// Hoy with an informe delivered today and two no-shows, one she charges: the store and her calendar mocked.

const store = vi.hoisted(() => ({ data: null as unknown }));
vi.mock('../../store', () => ({ useData: (select: (data: unknown) => unknown) => select(store.data), actions: {}, newId: () => 'nuevo', getData: () => store.data }));
vi.mock('../../connectors/calendar', () => ({ useCalendarEvents: () => ({ events: [], hide: async () => {}, unhide: async () => {} }) }));

const today = todayIso();
const tomorrow = addDays(today, 1);
const task = (id: string, text: string, over: Partial<Task> = {}): Task => ({ id, text, done: false, createdAt: '2026-11-28T09:00:00.000Z', ...over });
const withPhones = samplePatients.map((p) => (p.id === 'sergio' || p.id === 'elena' ? { ...p, phone: '600 111 222' } : p));
const session = (patch: Partial<Session>): Session => ({
  id: 's', patientId: 'pablo', date: today, time: '10:00', modality: 'inPerson', priceCents: 5000, status: 'done', payment: 'cash', source: 'panel', ...patch,
});
store.data = {
  sessions: [
    session({}),
    session({ id: 'inf', patientId: 'lucia', kind: 'report', time: '', modality: 'online', priceCents: 15_000, payment: null }),
    session({ id: 'ns', patientId: 'marta', time: '11:00', status: 'noShow', payment: null }),
    session({ id: 'nsb', patientId: 'andres', time: '12:00', status: 'noShow', noShowBillable: true, payment: null }),
    // Tomorrow: always within the 48 hours Recordatorios looks ahead, whatever the time now.
    session({ id: 'rem-sergio', patientId: 'sergio', date: tomorrow, time: '10:00', modality: 'online', status: 'upcoming', payment: null }),
    session({ id: 'rem-nuria', patientId: 'nuria', date: tomorrow, time: '11:00', status: 'upcoming', payment: null }),
    session({ id: 'rem-elena', patientId: 'elena', date: tomorrow, time: '12:00', status: 'upcoming', payment: null, remindedAt: '2026-11-29T18:00:00.000Z', reminderChannel: 'whatsapp' }),
  ],
  tasks: [
    task('t-today', 'Llamar al colegio', { due: today }),
    task('t-later', 'Renovar el seguro', { due: addDays(today, 3) }),
    task('t-done', 'Comprar cuadernos', { done: true }),
  ],
  patients: withPhones,
  invoices: [],
  settings: sampleSettings,
  ui: { discreet: false },
};

const { Hoy } = await import('./Hoy');
const html = renderToStaticMarkup(
  <MemoryRouter>
    <Hoy />
  </MemoryRouter>,
);
const named = (id: string) => samplePatients.find((p) => p.id === id)!.name;

describe('Hoy', () => {
  it('keeps an informe out of the agenda and the week, and counts it apart in the month', () => {
    expect(html).toContain(named('pablo'));
    expect(html).not.toContain(named('lucia'));
    expect(html).toContain('3 sesiones');
    expect(html).toContain('1 sesión · 1 informe');
  });

  it('shows her tasks: due ones in Por hacer too, done ones folded', () => {
    const tick = (text: string) => html.split(`aria-label="Hecha: ${text}"`).length - 1;
    expect(tick('Llamar al colegio')).toBe(2);
    expect(tick('Renovar el seguro')).toBe(1);
    expect(html).toContain('Hechas (1)');
    expect(html.slice(html.indexOf('Hechas (1)'))).toContain('Comprar cuadernos');
    expect(html).toContain('aria-label="Nueva tarea"');
  });

  it('asks for the monthly copy, linked to where she downloads it', () => {
    expect(html).toContain('Descargar la copia del mes');
    expect(html).toContain('Aún no hay ninguna');
    expect(html).toContain('href="/ajustes/datos"');
  });

  it('offers a one-tap WhatsApp reminder with her message, folds the reminded and lists who has no phone', () => {
    const reminders = html.slice(html.indexOf('>Recordatorios<'));
    const link = /<a href="(https:\/\/web\.whatsapp\.com\/[^"]+)" target="_blank" rel="noreferrer"[^>]*aria-label="WhatsApp a ([^"]+)"/.exec(reminders);
    expect(link?.[2]).toBe(named('sergio'));
    const url = new URL(link![1].replace(/&amp;/g, '&'));
    expect(url.pathname).toBe('/send');
    expect(url.searchParams.get('phone')).toBe('34600111222');
    expect(url.searchParams.get('text')).toMatch(/^Hola Sergio, te recuerdo tu cita del \S+ \d+ de \S+ a las 10:00 \(Online\)\./);
    expect(reminders.slice(reminders.indexOf('Sin teléfono'))).toContain('href="/pacientes/nuria"');
    expect(reminders).toContain('Recordados (1)');
    expect(reminders.slice(reminders.indexOf('Recordados (1)'))).toContain(named('elena'));
    expect(reminders.match(/web\.whatsapp\.com/g)).toHaveLength(1);
  });

  it('opens every month\'s unpaid sessions from "cobros pendientes", the ones it counts', () => {
    const link = /<a class="[^"]*" href="([^"]+)"[^>]*>(?:(?!<\/a>).)*2 cobros pendientes/.exec(html);
    expect(link?.[1].replace(/&amp;/g, '&')).toBe('/sesiones?mes=todos&filtro=sincobrar');
  });

  it('opens exactly the patients it counts from "pacientes sin DNI"', () => {
    const link = /<a class="[^"]*" href="([^"]+)"[^>]*>(?:(?!<\/a>).)*2 pacientes sin DNI/.exec(html);
    expect(link?.[1]).toBe('/pacientes?filtro=sindocumento');
  });

  it('opens every month\'s unmarked past sessions from "sin marcar", the ones it counts', () => {
    const before = store.data as { sessions: Session[] };
    // Two past sessions nobody marked, weeks apart, so in two months whatever today is.
    const unmarked = [session({ id: 'u1', date: addDays(today, -40), status: 'upcoming', payment: null }), session({ id: 'u2', date: addDays(today, -3), status: 'upcoming', payment: null })];
    store.data = { ...before, sessions: [...before.sessions, ...unmarked] };
    const withUnmarked = renderToStaticMarkup(
      <MemoryRouter>
        <Hoy />
      </MemoryRouter>,
    );
    store.data = before;
    const link = /<a class="[^"]*" href="([^"]+)"[^>]*>(?:(?!<\/a>).)*2 sesiones sin marcar/.exec(withUnmarked);
    expect(link?.[1].replace(/&amp;/g, '&')).toBe('/sesiones?mes=todos&filtro=sinmarcar');
  });

  it('charges a no-show in one tap, and offers the payment of one she charges', () => {
    const marta = html.slice(html.indexOf(named('marta')), html.indexOf(named('andres')));
    expect(marta).toContain('Cobrar igualmente');
    const andres = html.slice(html.indexOf(named('andres')));
    expect(andres).toContain('>No acude</span>');
    expect(andres).toContain(`aria-label="Cobro de ${named('andres')}"`);
    expect(andres.slice(0, andres.indexOf('Editar sesión'))).not.toContain('Cobrar igualmente');
  });
});
