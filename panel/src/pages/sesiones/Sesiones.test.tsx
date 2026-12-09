import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InboxEvent } from '../../../supabase/functions/_shared/contract';
import type { Range } from '../../connectors/calendar';
import type { Session } from '../../domain/types';
import { samplePatients, sampleSettings } from '../../sample';
import type { AppData } from '../../store';
import { todo } from '../hoy/todo';

// Sesiones with her Google Calendar connected: the local stack cannot reach Google, so the calendar read is stubbed with
// the events calendar-inbox would answer, and the page is rendered as she would see it on 29 November 2026.

const session = (id: string, patientId: string, date: string, time: string, over: Partial<Session> = {}): Session => ({
  id, patientId, date, time, modality: 'online', priceCents: 5000, status: 'upcoming', payment: null, source: 'panel', ...over,
});
const sessions: Session[] = [
  session('n-lucia', 'lucia', '2026-12-02', '', { source: 'notion' }),
  session('pablo-1', 'pablo', '2026-12-03', '19:00'),
  session('marta-1', 'marta', '2026-12-03', '19:30'),
  session('done-1', 'lucia', '2026-11-26', '10:00', { status: 'done', payment: 'cash' }),
  // Held and not paid, in two months: Hoy counts both as cobros pendientes.
  session('owed-oct', 'pablo', '2026-10-14', '18:00', { status: 'done' }),
  session('owed-nov', 'marta', '2026-11-18', '17:00', { status: 'done', priceCents: 6000 }),
  // Past and never marked, in two months: Hoy counts both as sesiones sin marcar.
  session('unmarked-oct', 'pablo', '2026-10-20', '18:00'),
  session('unmarked-nov', 'marta', '2026-11-24', '17:00'),
];
const events: InboxEvent[] = [
  { id: 'e-lucia', date: '2026-12-02', time: '17:00', minutes: 50, title: 'Lucía Fernández' },
  { id: 'e-raul', date: '2026-12-04', time: '12:00', minutes: 50, title: 'Consulta nueva' },
  { id: 'e-hidden', date: '2026-12-01', time: '09:00', minutes: 60, title: 'Dentista' },
].map((e) => (e.id === 'e-hidden' ? { ...e, hidden: true } : e));

const asked: Range[] = [];
let connected = true;
vi.mock('../../connectors/calendar', () => ({
  useCalendarEvents: (range: Range) => {
    asked.push(range);
    const all = connected ? events.filter((e) => e.date >= range.from && e.date <= range.to) : [];
    return { all, events: all.filter((e) => !e.hidden), hidden: all.filter((e) => e.hidden), hide: vi.fn(), unhide: vi.fn() };
  },
}));
const data = { version: 1, patients: samplePatients, sessions, invoices: [], settings: sampleSettings, ui: { discreet: false } } as unknown as AppData;
vi.mock('../../store', async (original) => ({ ...(await original<typeof import('../../store')>()), useData: <T,>(select: (d: AppData) => T) => select(data) }));

vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date('2026-11-29T10:00:00'));
afterAll(() => vi.useRealTimers());

const { Sesiones } = await import('./Sesiones');
const render = (url: string) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[url]}>
      <Sesiones />
    </MemoryRouter>,
  );
const arrow = (html: string, label: string) => html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0];
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

beforeEach(() => {
  asked.length = 0;
  connected = true;
});

describe('Sesiones > Tabla', () => {
  it('lists December: its sessions still to come, and her calendar events as entries beside them', () => {
    const html = render('/sesiones?mes=2026-12');
    expect(asked).toContainEqual({ from: '2026-12-01', to: '2026-12-31' });
    const plain = text(html);
    expect(plain).not.toContain('Sin sesiones');
    expect(plain).not.toContain('Mostrar próximas');
    expect(plain.match(/Próxima/g)?.length).toBe(3);
    // The Notion session without a time is the match of the event her title names; the other offers Registrar.
    expect(html).toContain('aria-label="Enlazar con la sesión de Lucía Fernández Ortega, mié 2 · 17:00"');
    expect(html).toContain('aria-label="Paciente de vie 4 · 12:00"');
    expect(plain).toContain('Consulta nueva');
    expect(html).toContain('border-dashed');
    expect(plain).not.toContain('Dentista');
    // The phone list says what each day holds.
    expect(plain).toContain('1 sesión · 1 en tu calendario');
    expect(plain).toMatch(/vie 4 1 en tu calendario/);
    // The total is what the table lists: three sessions at 50 €.
    expect(plain).toMatch(/Total 3 sesiones 150\s€/);
  });

  it('shows no entries under a filter of sessions, and none at all without Google', () => {
    expect(text(render('/sesiones?mes=2026-12&filtro=sincobrar'))).not.toContain('En tu calendario');
    connected = false;
    expect(text(render('/sesiones?mes=2026-12'))).not.toContain('En tu calendario');
  });

  it('jumps to a month from a field beside Hoy that shows the month on screen', () => {
    const html = render('/sesiones?mes=2026-12');
    expect(html).toMatch(/>Hoy<\/button><input type="month" aria-label="Ir al mes"[^>]*value="2026-12"/);
  });

  it('opens this month or week for anything else in the URL, instead of crashing', () => {
    for (const url of ['/sesiones?mes=hola', '/sesiones?mes=%2B010000', '/sesiones?mes=2026-13', '/sesiones?vista=semana&semana=hola', '/sesiones?vista=semana&semana=%2B010000-01&dia=x']) {
      expect(() => render(url)).not.toThrow();
    }
    expect(render('/sesiones?mes=2026-13')).not.toContain('Invalid Date');
  });

  it('lists under Sin cobrar every month\'s unpaid sessions, the ones Hoy counts, from the link Hoy opens', () => {
    const plain = text(render('/sesiones?mes=todos&filtro=sincobrar'));
    const owed = todo(samplePatients, sessions, [], '2026-11-29').unpaid;
    expect(owed).toEqual({ count: 2, cents: 11_000 });
    expect(plain).toContain('Todos los meses');
    expect(plain).toContain('14/10/2026');
    expect(plain).toContain('18/11/2026');
    expect(plain).toMatch(/Total 2 sesiones 110\s€/);
    expect(plain).toContain('Sin cobrar · 2');
    // One month alone lists only its own, and offers the rest.
    const november = text(render('/sesiones?mes=2026-11&filtro=sincobrar'));
    expect(november).toMatch(/Total 1 sesión 60\s€/);
    expect(november).toContain('Todos los meses');
    // "todos" means every month only under Sin cobrar.
    expect(text(render('/sesiones?mes=todos'))).toContain('Noviembre 2026');
  });

  it('lists under Sin marcar every month\'s past sessions nobody marked, the ones Hoy counts, from the link Hoy opens', () => {
    const plain = text(render('/sesiones?mes=todos&filtro=sinmarcar'));
    expect(todo(samplePatients, sessions, [], '2026-11-29').unmarked).toEqual({ count: 2 });
    expect(plain).toContain('Todos los meses');
    expect(plain).toContain('20/10/2026');
    expect(plain).toContain('24/11/2026');
    expect(plain).toContain('Sin marcar · 2');
    expect(plain).toMatch(/Total 2 sesiones/);
    // Still to come (2 and 3 December) is not unmarked.
    expect(plain).not.toContain('02/12/2026');
    expect(text(render('/sesiones?mes=2026-11&filtro=sinmarcar'))).toContain('Sin marcar · 1');
  });

  it("stops the month arrows at the calendar's first and last month", () => {
    expect(arrow(render('/sesiones?mes=1900-01'), 'Mes anterior')).toContain('disabled=""');
    expect(arrow(render('/sesiones?mes=2999-12'), 'Mes siguiente')).toContain('disabled=""');
    expect(arrow(render('/sesiones?mes=2999-12'), 'Mes anterior')).not.toContain('disabled=""');
  });

  it('says "Sin sesiones" only for a month with nothing in it', () => {
    expect(text(render('/sesiones?mes=2027-02'))).toContain('Sin sesiones');
  });
});

describe('Sesiones > Semana', () => {
  it('reads the week on screen and puts each timed event in its hour row', () => {
    const html = render('/sesiones?vista=semana&semana=2026-11-30');
    expect(asked).toContainEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(html).toContain('aria-label="En tu calendario: Lucía Fernández, mié 2 · 17:00"');
    expect(html).toContain('aria-label="En tu calendario: Consulta nueva, vie 4 · 12:00"');
    expect(text(html)).not.toContain('Dentista');
  });

  it('jumps to the week of a day from a field beside Hoy that shows the day open', () => {
    expect(render('/sesiones?vista=semana&semana=2026-11-30&dia=2026-12-03')).toMatch(/<input type="date" aria-label="Ir a la semana del día"[^>]*value="2026-12-03"/);
    expect(render('/sesiones?vista=semana&semana=2026-11-30')).toMatch(/aria-label="Ir a la semana del día"[^>]*value="2026-11-30"/);
  });

  it("stops the week arrows at the calendar's first and last week", () => {
    expect(arrow(render('/sesiones?vista=semana&semana=1900-01-01'), 'Semana anterior')).toContain('disabled=""');
    expect(arrow(render('/sesiones?vista=semana&semana=2999-12-31'), 'Semana siguiente')).toContain('disabled=""');
    expect(arrow(render('/sesiones?vista=semana&semana=2999-12-31'), 'Semana anterior')).not.toContain('disabled=""');
  });

  it('makes an hour row as tall as its busiest day, so two sessions in one hour do not clip', () => {
    const html = render('/sesiones?vista=semana&semana=2026-11-30');
    // 19:00 and 19:30 on Thursday share the 19:00 row: it is two blocks tall on every day.
    expect(html.match(/style="height:8rem"/g)?.length).toBe(8);
    expect(html.match(/style="height:4rem"/g)?.length).toBeGreaterThan(0);
  });
});
