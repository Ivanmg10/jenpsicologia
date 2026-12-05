import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { sampleInvoices } from '../../documents/fixtures';
import type { Session } from '../../domain/types';
import { initialVerifactuState } from '../../domain/verifactu';
import { novemberSessions, samplePatients, sampleSettings } from '../../sample';
import type { AppData } from '../../store';

// Facturas on 10 December: November issued, December's first sessions held and nothing else entered yet. Invented
// patients only.

const december: Session[] = novemberSessions.filter((s) => s.date < '2026-11-08' && s.status === 'done').map((s) => ({ ...s, id: `dic-${s.id}`, date: s.date.replace('2026-11', '2026-12') }));
const data = {
  version: 1,
  patients: samplePatients,
  sessions: [...novemberSessions, ...december],
  tasks: [],
  invoices: sampleInvoices,
  settings: sampleSettings,
  verifactu: initialVerifactuState,
  ui: { discreet: false },
} as unknown as AppData;
vi.mock('../../store', async (original) => ({ ...(await original<typeof import('../../store')>()), useData: <T,>(select: (d: AppData) => T) => select(data), getData: () => data }));

vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date('2026-12-10T10:00:00'));
afterAll(() => vi.useRealTimers());

const { Facturas } = await import('./Facturas');
const plain = renderToStaticMarkup(
  <MemoryRouter>
    <Facturas />
  </MemoryRouter>,
)
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ');

describe('Facturas, a month that may close early', () => {
  it('never reads "por emitir" before its last day: it says the day, or earlier only if she confirms', () => {
    expect(plain).not.toContain('por emitir');
    expect(plain).toMatch(/facturas? listas? el 31\/12, o antes si lo confirmas/);
  });

  it('says the same in the month list', () => {
    expect(plain).toContain('Diciembre el 31/12, o antes si lo confirmas');
  });
});
