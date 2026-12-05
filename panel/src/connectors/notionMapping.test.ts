import { describe, expect, it } from 'vitest';
import * as n from '../../supabase/functions/_shared/fixtures/notion';
import type { NotionDataSource } from '../../supabase/functions/_shared/contract';
import { builtInPaymentMethods } from '../domain/labels';
import { missingFields, pickSources, proposeMapping, withNewMethods } from './notionMapping';

const source = (raw: typeof n.patientsSource | typeof n.sessionsSource): NotionDataSource => ({
  id: raw.id,
  title: raw.title.map((t) => t.plain_text).join(''),
  url: raw.url,
  properties: Object.values(raw.properties).map((p: any) => ({ id: p.id, name: p.name, type: p.type, ...(p.select ? { options: p.select.options.map((o: { name: string }) => o.name) } : {}) })),
});
const sources = [source(n.sessionsSource), source(n.patientsSource)];
/** Her Pagado column with two options of her own. */
const withOptions = (extra: string[]): NotionDataSource[] =>
  sources.map((s) => ({ ...s, properties: s.properties.map((p) => (p.id === 'tPag' ? { ...p, options: [...(p.options ?? []), ...extra] } : p)) }));

describe('Notion mapping proposal', () => {
  it('finds her two databases by name', () => {
    const picked = pickSources(sources);
    expect([picked.patients?.title, picked.sessions?.title]).toEqual(['Pacientes', 'Sesiones Mensuales']);
  });

  it('proposes the mapping she has, columns and values, Pagado read against her methods (Tarjeta included)', () => {
    const { patients, sessions } = pickSources(sources);
    expect(proposeMapping(patients, sessions, builtInPaymentMethods, 'Europe/Madrid')).toEqual({
      ...n.mapping,
      sessions: { ...n.mapping.sessions, paymentValues: { ...n.mapping.sessions.paymentValues, Tarjeta: 'card' }, modalityText: { online: 'Online', inPerson: 'Presencial' } },
    });
  });

  it('maps an option to a method she added herself and leaves one she does not have for review', () => {
    const { patients, sessions } = pickSources(withOptions(['PayPal', 'Cheque']));
    const hers = [...builtInPaymentMethods, { id: 'paypal', label: 'Paypal', enabled: true }];
    const values = proposeMapping(patients, sessions, hers, 'Europe/Madrid').sessions.paymentValues;
    expect(values.PayPal).toBe('paypal');
    expect('Cheque' in values).toBe(false);
  });

  it('fills in a method she added in Cobros since her last import, keeping what she chose', () => {
    const found = withOptions(['Cheque']);
    const saved = { ...n.mapping, sessions: { ...n.mapping.sessions, paymentValues: { Efectivo: 'transfer' } } };
    const hers = [...builtInPaymentMethods, { id: 'cheque', label: 'Cheque', enabled: true }];
    expect(withNewMethods(saved, found, hers).sessions.paymentValues).toEqual({ Efectivo: 'transfer', Transferencia: 'transfer', Bizum: 'bizum', Tarjeta: 'card', Cheque: 'cheque' });
  });

  it('reads a Seguimiento option as follow-up, before the words of an ended treatment', () => {
    const withStatus = sources.map((s) => ({ ...s, properties: s.properties.map((p) => (p.id === 'sEst' ? { ...p, options: [...(p.options ?? []), 'Seguimiento', 'Seguimiento tras alta', 'En revisión'] } : p)) }));
    const { patients, sessions } = pickSources(withStatus);
    expect(proposeMapping(patients, sessions, builtInPaymentMethods, 'Europe/Madrid').patients.statusValues).toEqual({
      Activo: 'active',
      'Fin tratamiento': 'ended',
      Seguimiento: 'followUp',
      'Seguimiento tras alta': 'followUp',
      'En revisión': 'followUp',
    });
  });

  it('says which required fields still need a column', () => {
    const bare: NotionDataSource = { id: 'x', title: 'Sesiones', url: null, properties: [{ id: 'title', name: 'Nombre', type: 'title' }] };
    expect(missingFields(proposeMapping(undefined, bare, builtInPaymentMethods, 'Europe/Madrid'))).toEqual({ patients: ['name'], sessions: ['date', 'patient'] });
  });
});
