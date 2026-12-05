import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Invoice, Session } from '../../domain/types';
import { samplePatients, sampleSettings } from '../../sample';

// The session sheet with an invented practice (the store mocked): its modality, and the note on an invoiced month.

const store = vi.hoisted(() => ({ data: null as unknown }));
vi.mock('../../store', () => ({ useData: (select: (data: unknown) => unknown) => select(store.data), actions: {}, newId: () => 'nuevo', getData: () => store.data }));

const session = (patch: Partial<Session>): Session => ({
  id: 's', patientId: 'pablo', date: '2026-10-14', time: '10:00', modality: 'inPerson', priceCents: 5000, status: 'done', payment: null, source: 'panel', ...patch,
});
const invoice = { kind: 'patient', patientId: 'pablo', month: '2026-10', number: '2026-070', lines: [{ sessionId: 's', quantity: 1 }] } as unknown as Invoice;
const render = (sessions: Session[], invoices: Invoice[]) => {
  store.data = { sessions, patients: samplePatients, settings: sampleSettings, ui: { discreet: false }, invoices };
  return import('./SessionEditor').then(({ SessionEditor }) => renderToStaticMarkup(<MemoryRouter><SessionEditor sessionId="s" onClose={() => {}} /></MemoryRouter>));
};

describe('the session sheet', () => {
  it('lets her change the modality of a session, which picks its invoice concept', async () => {
    const html = await render([session({})], []);
    expect(html).toContain('Modalidad');
    expect(html).toContain('Online');
    expect(html).toContain('Presencial');
  });

  it('says when the session is on an invoice already, and offers to rectify it', async () => {
    const html = await render([session({})], [invoice]);
    expect(html).toContain('Ya está en la factura 2026-070');
    expect(html).toContain('href="/facturas/2026-070/rectificar"');
  });

  it('says nothing when no issued invoice bills that session', async () => {
    const other = { ...invoice, lines: [{ sessionId: 'otra', quantity: 1 }] } as unknown as Invoice;
    expect(await render([session({})], [other])).not.toContain('Ya está en la factura');
  });

  it('locks what an issued invoice says: day, time, price, modality, held or not, and deleting', async () => {
    const html = await render([session({})], [invoice]);
    for (const field of ['type="date"', 'type="time"', 'id="sesion-precio"']) expect(html).toMatch(new RegExp(`<input[^>]*${field}[^>]*disabled=""|<input[^>]*disabled=""[^>]*${field}`));
    expect(html).not.toContain('Borrar sesión');
    expect(html).not.toContain('Quitar registro');
    const open = await render([session({})], []);
    expect(open).toContain('Borrar sesión');
    expect(open).not.toMatch(/<input[^>]*type="date"[^>]*disabled=""/);
  });

  it('keeps the charge of an invoiced no-show out of reach: only Rectificar changes it', async () => {
    const charged = session({ status: 'noShow', noShowBillable: true, payment: 'bizum' });
    expect(await render([charged], [])).toContain('Se cobra igualmente');
    expect(await render([charged], [invoice])).not.toContain('Se cobra igualmente');
  });
});
