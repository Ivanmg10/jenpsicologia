import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { sampleSettings } from '../sample';
import { buildMonthInvoices, lastDayOfMonth, type InvoiceRun } from './invoices';
import { advanceNumbering, nextSequence } from './numbering';
import { conceptOf, templateOf } from './template';
import type { Invoice, Numbering, Patient, Session } from './types';

const MONTH = '2026-11';

const dni = fc.integer({ min: 0, max: 99_999_999 }).map((n) => String(n).padStart(8, '0') + 'TRWAGMYFPDXBNJZSQVHLCKE'[n % 23]);
const modality = fc.constantFrom('online' as const, 'inPerson' as const);
const priceCents = fc.integer({ min: 0, max: 20_000 });

function patient(id: string, incomplete: boolean): fc.Arbitrary<Patient> {
  const taxId = incomplete ? fc.option(dni, { nil: null }) : dni;
  const address = incomplete ? fc.option(fc.constant(`Calle ${id}, 1`), { nil: undefined }) : fc.constant(`Calle ${id}, 1`);
  return fc
    .record({
      number: fc.integer({ min: 1, max: 12 }),
      dni: taxId,
      address,
      tutor: fc.option(fc.record({ name: fc.constant(`Tutor ${id}`), dni: taxId, address }), { nil: undefined }),
      modality,
      priceCents,
    })
    .map((p) => ({ id, name: `Paciente ${id}`, status: 'active', defaultPayment: null, since: null, ...p }));
}

function session(patientIds: string[]): fc.Arbitrary<Omit<Session, 'id'>> {
  const pad = (n: number) => String(n).padStart(2, '0');
  return fc.record({
    patientId: fc.constantFrom(...patientIds),
    date: fc.tuple(fc.constantFrom('2026-10', MONTH, '2026-12'), fc.integer({ min: 1, max: 28 })).map(([m, d]) => `${m}-${pad(d)}`),
    time: fc.tuple(fc.integer({ min: 8, max: 21 }), fc.constantFrom('00', '30')).map(([h, m]) => `${pad(h)}:${m}`),
    modality,
    priceCents,
    status: fc.constantFrom('done' as const, 'upcoming' as const, 'noShow' as const),
    payment: fc.constantFrom(null, 'transfer' as const, 'bizum' as const, 'cash' as const),
    noShowBillable: fc.boolean(),
    source: fc.constant('panel' as const),
    kind: fc.option(fc.constant('report' as const), { nil: undefined }),
  });
}

const numbering: fc.Arbitrary<Numbering> = fc.record({
  prefix: fc.constantFrom('', 'F-', 'EP'),
  includeYear: fc.boolean(),
  shortYear: fc.boolean(),
  digits: fc.integer({ min: 1, max: 5 }),
  yearlyReset: fc.boolean(),
  last: fc.option(fc.record({ year: fc.constantFrom(2025, 2026), sequence: fc.integer({ min: 1, max: 999 }) }), { nil: null }),
});

/** Patients, their sessions around November and a series; `missingDni` lets some payers lack a DNI. */
const world = (missingDni: boolean) =>
  fc.uniqueArray(fc.stringMatching(/^[a-z]{1,4}$/), { minLength: 1, maxLength: 8 }).chain((ids) =>
    fc.record({
      patients: fc.tuple(...ids.map((id) => patient(id, missingDni))),
      sessions: fc.array(session(ids), { maxLength: 40 }).map((list) => list.map((s, i): Session => ({ ...s, id: `s${i}` }))),
      numbering,
    }),
  );

const run = (patients: Patient[], sessions: Session[], series: Numbering, month = MONTH) =>
  buildMonthInvoices(patients, sessions, month, { ...sampleSettings, numbering: series }, lastDayOfMonth(month));
const documents = (result: InvoiceRun) => (result.status === 'ready' ? result.invoices : result.drafts);
const billable = (s: Session, month = MONTH) => s.date.startsWith(month) && (s.status !== 'noShow' || s.noShowBillable === true);

function invoicesOf(result: InvoiceRun): Invoice[] {
  if (result.status === 'blocked') throw new Error('blocked');
  return result.invoices;
}

describe('buildMonthInvoices properties', () => {
  it('numbers gaplessly and strictly increasing, within a month and on into the next', () => {
    fc.assert(
      fc.property(world(false), ({ patients, sessions, numbering: series }) => {
        const november = invoicesOf(run(patients, sessions, series));
        const december = invoicesOf(run(patients, sessions, advanceNumbering(series, november), '2026-12'));
        const issued = [...november, ...december];
        const first = nextSequence(series, 2026);
        expect(issued.map((i) => i.sequence)).toEqual(issued.map((_, index) => first + index));
        expect(new Set(issued.map((i) => i.number)).size).toBe(issued.length);
      }),
    );
  });

  it('makes every invoice total the sum of its lines', () => {
    fc.assert(
      fc.property(world(true), ({ patients, sessions, numbering: series }) => {
        for (const doc of documents(run(patients, sessions, series))) {
          expect(doc.totalCents).toBe(doc.lines.reduce((sum, line) => sum + line.quantity * line.unitCents, 0));
          expect(doc.totalCents).toBe(doc.lines.reduce((sum, line) => sum + line.amountCents, 0));
        }
      }),
    );
  });

  it('puts every billable session of the month in exactly one invoice, its patient\'s, and nothing else', () => {
    fc.assert(
      fc.property(world(true), ({ patients, sessions, numbering: series }) => {
        const owner = new Map<string, string[]>();
        for (const doc of documents(run(patients, sessions, series))) {
          for (const line of doc.lines) owner.set(line.sessionId ?? '', [...(owner.get(line.sessionId ?? '') ?? []), doc.patientId ?? '']);
        }
        for (const s of sessions) expect(owner.get(s.id) ?? []).toEqual(billable(s) ? [s.patientId] : []);
        expect([...owner.keys()].every((id) => sessions.some((s) => s.id === id))).toBe(true);
      }),
    );
  });

  it('words each session by its modality and each informe by her informe concept, informes after sessions', () => {
    fc.assert(
      fc.property(world(true), ({ patients, sessions, numbering: series }) => {
        const byId = new Map(sessions.map((s) => [s.id, s]));
        for (const doc of documents(run(patients, sessions, series))) {
          const billed = doc.lines.map((line) => byId.get(line.sessionId ?? '')!);
          expect(doc.lines.map((line) => line.description)).toEqual(billed.map((s) => conceptOf(templateOf(sampleSettings), s)));
          const kinds = billed.map((s) => (s.kind === 'report' ? 1 : 0));
          expect(kinds).toEqual([...kinds].sort());
        }
      }),
    );
  });

  it('gives identical output on the same input, in any input order', () => {
    const shuffled = world(true).chain((w) =>
      fc.record({
        w: fc.constant(w),
        patients: fc.shuffledSubarray(w.patients, { minLength: w.patients.length }),
        sessions: fc.shuffledSubarray(w.sessions, { minLength: w.sessions.length }),
      }),
    );
    fc.assert(
      fc.property(shuffled, ({ w, patients, sessions }) => {
        const once = run(w.patients, w.sessions, w.numbering);
        expect(run(w.patients, w.sessions, w.numbering)).toStrictEqual(once);
        expect(run(patients, sessions, w.numbering)).toStrictEqual(once);
      }),
    );
  });

  it('issues nothing exactly when someone billed has no DNI or no address', () => {
    fc.assert(
      fc.property(world(true), ({ patients, sessions, numbering: series }) => {
        const result = run(patients, sessions, series);
        const billed = new Set(sessions.filter((s) => billable(s)).map((s) => s.patientId));
        const missing = patients.filter((p) => billed.has(p.id) && (!(p.tutor ?? p).dni || !(p.tutor ?? p).address)).map((p) => p.id);
        expect(result.status).toBe(missing.length ? 'blocked' : 'ready');
        if (result.status === 'blocked') expect([...new Set(result.blocking.map((b) => b.patientId))].sort()).toEqual(missing.sort());
      }),
    );
  });
});
