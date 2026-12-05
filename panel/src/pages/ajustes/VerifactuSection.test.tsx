import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { VerifactuProducer } from '../../domain/types';
import { initialVerifactuState } from '../../domain/verifactu';
import { sampleSettings } from '../../sample';
import type { AppData } from '../../store';

// Ajustes > VeriFactu before and after the producer is typed. The producer is invented.

const data = { version: 1, patients: [], sessions: [], tasks: [], invoices: [], settings: sampleSettings, verifactu: initialVerifactuState, ui: { discreet: false } } as unknown as AppData;
vi.mock('../../store', async (original) => ({ ...(await original<typeof import('../../store')>()), useData: <T,>(select: (d: AppData) => T) => select(data), getData: () => data }));

const { VerifactuSection } = await import('./VerifactuSection');
const render = () =>
  renderToStaticMarkup(
    <MemoryRouter>
      <VerifactuSection />
    </MemoryRouter>,
  );
const declaration = (html: string) => html.slice(html.indexOf('<article')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('Ajustes > VeriFactu', () => {
  it('asks for the producer and says in the declaración what is missing, never a placeholder', () => {
    const html = render();
    for (const id of ['productor-nombre', 'productor-nif', 'productor-direccion', 'productor-lugar', 'productor-fecha']) expect(html).toContain(`id="${id}"`);
    expect(declaration(html)).toContain('Para firmarla falta el nombre o la razón social, el NIF, la dirección, el lugar de firma, la fecha de firma del productor.');
    expect(declaration(html)).not.toMatch(/\[[A-ZÁÉÍÓÚ/ ]+\]/);
  });

  it('prints the producer she saved in the declaración', () => {
    const producer: VerifactuProducer = { name: 'Programas Inventados S.L.', taxId: 'B12345674', address: 'Calle Falsa, 1, 30001 Murcia', place: 'Murcia', signedOn: '2026-12-05' };
    data.settings = { ...sampleSettings, verifactuProducer: producer };
    const text = declaration(render());
    expect(text).toContain('Programas Inventados S.L.');
    expect(text).toContain('B12345674');
    expect(text).toContain('05/12/2026, Murcia, España');
    expect(text).not.toContain('Falta');
  });
});
