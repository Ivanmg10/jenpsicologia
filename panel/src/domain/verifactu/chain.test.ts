import { describe, expect, it } from 'vitest';
import { buildMonthInvoices } from '../invoices';
import type { Patient, Settings } from '../types';
import { octoberSessions, samplePatients, sampleSettings } from '../../sample';
import { huella } from './huella';
import { initialVerifactuState, registerAnnulment, registerInvoices, verifyChain } from './index';
import type { RegistroAlta, VerifactuRecord, VerifactuState } from './types';

const settings: Settings = { ...sampleSettings, fiscal: { ...sampleSettings.fiscal, taxId: '89890001K' } };
const patients: Patient[] = samplePatients.map((p) => (p.dni || p.tutor ? p : { ...p, dni: '12345678Z' }));
const run = buildMonthInvoices(patients, octoberSessions, '2026-10', settings, '2026-10-31');
if (run.status === 'blocked') throw new Error('October is ready in the design data');
const october = run.invoices;
const now = new Date('2026-11-23T16:40:00Z');

async function chain(): Promise<VerifactuState> {
  const { state } = await registerInvoices(initialVerifactuState, october.slice(0, 4), settings, now);
  return registerAnnulment(state, october[1].number, now, undefined);
}

const withRecord = (state: VerifactuState, index: number, record: VerifactuRecord): VerifactuState => ({
  ...state,
  records: state.records.map((r, i) => (i === index ? record : r)),
});

describe('verifyChain', () => {
  it('accepts an empty chain and a chain of altas and an anulación as the system wrote them', async () => {
    expect(await verifyChain(initialVerifactuState)).toEqual({ ok: true, count: 0 });
    expect(await verifyChain(await chain())).toEqual({ ok: true, count: 5 });
  });

  it('finds a record whose hashed content was changed', async () => {
    const state = await chain();
    const second = state.records[2] as RegistroAlta;
    expect(await verifyChain(withRecord(state, 2, { ...second, ImporteTotal: '1.00' }))).toEqual({ ok: false, index: 2, reason: 'huella' });
  });

  it('finds a change even when its fingerprint was recomputed, at the next record', async () => {
    const state = await chain();
    const changed = { ...(state.records[2] as RegistroAlta), ImporteTotal: '1.00' };
    const rehashed = { ...changed, Huella: await huella(changed) };
    expect(await verifyChain(withRecord(state, 2, rehashed))).toEqual({ ok: false, index: 3, reason: 'link' });
  });

  it('finds a record taken out of the middle or two records swapped', async () => {
    const state = await chain();
    expect(await verifyChain({ ...state, records: state.records.filter((_, i) => i !== 1) })).toEqual({ ok: false, index: 1, reason: 'link' });
    const [a, b, ...rest] = state.records;
    expect(await verifyChain({ ...state, records: [b, a, ...rest] })).toMatchObject({ ok: false, index: 0 });
  });

  it('finds the last record removed', async () => {
    const state = await chain();
    expect(await verifyChain({ ...state, records: state.records.slice(0, -1) })).toEqual({ ok: false, index: 4, reason: 'last' });
  });

  it('finds a chain that no longer starts at its first record', async () => {
    const state = await chain();
    expect(await verifyChain({ ...state, records: state.records.slice(1) })).toEqual({ ok: false, index: 0, reason: 'link' });
  });
});
