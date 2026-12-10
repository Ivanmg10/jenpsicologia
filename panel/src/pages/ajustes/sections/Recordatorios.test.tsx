import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { sampleSettings } from '../../../sample';
import type { AppData } from '../../../store';

// Ajustes > Recordatorios with her own template saved: the preview fills it with an invented patient.

const data = { settings: { ...sampleSettings, reminders: { template: 'Hola {nombre}: {dia}, {hora}, {modalidad}', windowHours: 24, emailAuto: false } } } as unknown as AppData;
vi.mock('../../../store', async (original) => ({ ...(await original<typeof import('../../../store')>()), useData: <T,>(select: (d: AppData) => T) => select(data), getData: () => data }));

const { Recordatorios } = await import('./Recordatorios');
const html = renderToStaticMarkup(
  <MemoryRouter>
    <Recordatorios />
  </MemoryRouter>,
);

describe('Ajustes > Recordatorios', () => {
  it('shows her template, the placeholders and a preview filled with an invented patient', () => {
    expect(html).toContain('Hola {nombre}: {dia}, {hora}, {modalidad}</textarea>');
    for (const p of ['{nombre}', '{dia}', '{hora}', '{modalidad}']) expect(html).toContain(`<code class="rounded bg-surface-2 px-1 text-ink-2">${p}</code>`);
    expect(html).toMatch(/Hola Lucía: \S+ \d+ de \S+, 17:00, Online<\/p>/);
    expect(html).toContain('Volver al texto inicial');
  });

  it('offers 24, 48 and 72 hours, hers selected, and the email switch with its hint', () => {
    expect(html).toMatch(/aria-pressed="true"[^>]*>24 h</);
    expect(html).toContain('>48 h<');
    expect(html).toContain('>72 h<');
    expect(html).toContain('Enviar también por email automáticamente');
    expect(html).toContain('Sale de citas@edenpsicologia.com hacia el email de su ficha');
    expect(html).toMatch(/role="switch" aria-checked="false"/);
  });
});
