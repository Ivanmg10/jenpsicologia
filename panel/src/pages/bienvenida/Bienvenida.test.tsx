import { isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { sampleSettings } from '../../sample';
import type { AppData } from '../../store';
import { beforeOnboarding } from '../../Shell';
import { wizardPath, wizardStepAt } from './wizard';

// Bienvenida for a new account (an invented practice): her prices and hours as a step, and the pages it sends her to
// reachable and leading back to it.

const saved = vi.hoisted(() => ({ settings: [] as unknown[] }));
const data = {
  settings: { ...sampleSettings, onboarded: false, hours: { sessionMinutes: 55, days: [{ weekday: 2, start: '16:00', end: '20:00' }, { weekday: 1, start: '10:00', end: '14:00' }] } },
  patients: [],
  sessions: [],
  invoices: [],
} as unknown as AppData;
vi.mock('../../store', async (original) => ({
  ...(await original<typeof import('../../store')>()),
  useData: <T,>(select: (d: AppData) => T) => select(data),
  actions: { saveSettings: (patch: unknown) => saved.settings.push(patch) },
}));
// Effects and state as on first render: the step's save is called on what it shows.
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useState: <T,>(init: T | (() => T)) => [init instanceof Function ? init() : init, () => {}] }));

const { Bienvenida, SessionsStep, BackToWizard } = await import('./Bienvenida');
const render = (url: string, page = <Bienvenida />) => renderToStaticMarkup(<MemoryRouter initialEntries={[url]}>{page}</MemoryRouter>);

describe('Bienvenida', () => {
  it('asks for her prices, session length and week as its third step', () => {
    const html = render('/bienvenida?paso=3');
    expect(html).toContain('Precios y horario');
    expect(html).toMatch(/id="ses-online"[^>]*value="60"/);
    expect(html).toMatch(/id="ses-presencial"[^>]*value="50"/);
    expect(html).toMatch(/id="ses-duracion"[^>]*value="55"/);
    expect(html).toContain('Horario semanal');
  });

  it('saves them as Ajustes > Sesiones y horario does, the week in order', () => {
    const onNext = vi.fn();
    const step = SessionsStep({ onNext });
    if (!isValidElement<{ onNext: () => void }>(step)) throw new Error('no step');
    step.props.onNext();
    expect(saved.settings).toEqual([{ prices: data.settings.prices, hours: { sessionMinutes: 55, days: [{ weekday: 1, start: '10:00', end: '14:00' }, { weekday: 2, start: '16:00', end: '20:00' }] } }]);
    expect(onNext).toHaveBeenCalledOnce();
  });

  it('opens the new patient form from Añadir pacientes, a page she can reach before finishing', () => {
    const html = render(wizardPath('pacientes'));
    expect(html).toContain('href="/pacientes?nuevo=1"');
    expect(html).toContain('href="/ajustes/conexiones/notion"');
    expect(beforeOnboarding('/pacientes')).toBe(true);
    expect(beforeOnboarding('/pacientes/p1')).toBe(true);
    expect(beforeOnboarding('/ajustes/conexiones/calendario')).toBe(true);
    expect(beforeOnboarding('/facturas')).toBe(false);
  });

  it('leads back from those pages to its step until she finishes it', () => {
    expect(wizardPath('pacientes')).toBe('/bienvenida?paso=4');
    expect(wizardPath('calendario')).toBe('/bienvenida?paso=5');
    expect(render('/pacientes', <BackToWizard step="pacientes" />)).toContain('href="/bienvenida?paso=4"');
    expect(render('/ajustes/conexiones/calendario', <BackToWizard step="calendario"><a href="/ajustes/conexiones">Ajustes · Conexiones</a></BackToWizard>)).toContain('href="/bienvenida?paso=5"');
  });

  it('opens a step it can show whatever ?paso= says: 2.5, 0, -1 and text open the first, 99 the last', () => {
    for (const paso of ['2.5', '0', '-1', 'abc', '1e1', '']) expect(render(`/bienvenida?paso=${paso}`)).toContain('Tus datos de facturación');
    expect(wizardStepAt('99')).toBe(6);
    expect(wizardStepAt('3')).toBe(3);
  });
});
