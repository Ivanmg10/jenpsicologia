import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { novemberSessions, octoberSessions } from '../sample';
import data from '../sample/sample-data.json';
import { methodRows, monthTotals } from './totals';
import type { Session } from './types';

const cents = (euros: number) => euros * 100;

describe('monthTotals on the design data', () => {
  it('matches the November figures: 28 held, 235 € pending, 2.105 € expected', () => {
    const totals = monthTotals(novemberSessions, '2026-11');
    const t = data.totales;
    expect(totals.done).toEqual({ count: t.hechasHastaHoy.sesiones, reports: 0, cents: cents(t.hechasHastaHoy.importe) });
    expect(totals.pending).toEqual({ count: 5, reports: 0, cents: 23_500 });
    expect(totals.pending).toEqual({ count: t.pendiente.sesiones, reports: 0, cents: cents(t.pendiente.importe) });
    expect(totals.expected).toEqual({ count: 40, reports: 0, cents: 210_500 });
    expect(totals.expected).toEqual({ count: t.previstoMes.sesiones, reports: 0, cents: cents(t.previstoMes.importe) });
    expect(totals.upcoming).toEqual({ count: t.quedan.sesiones, reports: 0, cents: cents(t.quedan.importe) });
    expect(totals.paid.cents).toBe(cents(t.cobrado));
    expect(totals.paid.byMethod).toEqual({
      transfer: cents(t.cobradoPorMetodo.Transferencia),
      bizum: cents(t.cobradoPorMetodo.Bizum),
      cash: cents(t.cobradoPorMetodo.Efectivo),
    });
    expect(totals.noShows.count).toBe(t.noAcude.length);
  });

  it('counts a no-show only once she bills it', () => {
    const billed = novemberSessions.map((s) => (s.status === 'noShow' ? { ...s, noShowBillable: true } : s));
    expect(monthTotals(billed, '2026-11').expected).toEqual({ count: 41, reports: 0, cents: 216_500 });
    expect(monthTotals(billed, '2026-11').pending).toEqual({ count: 6, reports: 0, cents: 29_500 });
  });

  it('reads October as fully paid, 1.820 €', () => {
    const totals = monthTotals(octoberSessions, '2026-10');
    expect(totals.expected.cents).toBe(182_000);
    expect(totals.paid.cents).toBe(182_000);
    expect(totals.pending).toEqual({ count: 0, reports: 0, cents: 0 });
  });
});

describe('monthTotals with informes', () => {
  const informe = (patch: Partial<Session>): Session => ({
    id: 'inf', patientId: 'lucia', kind: 'report', date: '2026-11-20', time: '', modality: 'online', priceCents: 15_000, status: 'done', payment: null, source: 'panel', ...patch,
  });

  it('adds them to the money and counts them apart from the sessions', () => {
    const before = monthTotals(novemberSessions, '2026-11');
    const after = monthTotals([...novemberSessions, informe({}), informe({ id: 'inf-2', priceCents: 9000, payment: 'bizum' })], '2026-11');
    expect(after.done).toEqual({ count: before.done.count, reports: 2, cents: before.done.cents + 24_000 });
    expect(after.expected).toEqual({ count: before.expected.count, reports: 2, cents: before.expected.cents + 24_000 });
    expect(after.pending).toEqual({ count: before.pending.count, reports: 1, cents: before.pending.cents + 15_000 });
    expect(after.paid.cents).toBe(before.paid.cents + 9000);
    expect(after.paid.byMethod.bizum).toBe(before.paid.byMethod.bizum + 9000);
    expect(after.upcoming).toEqual(before.upcoming);
  });
});

describe('monthTotals by method', () => {
  const session = fc.record({
    day: fc.integer({ min: 1, max: 28 }),
    priceCents: fc.integer({ min: 0, max: 50_000 }),
    status: fc.constantFrom<Session['status']>('done', 'upcoming', 'noShow'),
    noShowBillable: fc.boolean(),
    // Built-in ids, her own, and ids no list knows any more.
    payment: fc.option(fc.oneof(fc.constantFrom('cash', 'transfer', 'bizum', 'card'), fc.string({ minLength: 1, maxLength: 8 })), { nil: null }),
  });

  it('always sums to the paid total, whatever the methods are', () => {
    fc.assert(
      fc.property(fc.array(session, { maxLength: 60 }), (raw) => {
        const sessions: Session[] = raw.map((s, i) => ({
          id: String(i),
          patientId: 'p',
          date: `2026-11-${String(s.day).padStart(2, '0')}`,
          time: '10:00',
          modality: 'online',
          priceCents: s.priceCents,
          status: s.status,
          noShowBillable: s.noShowBillable,
          payment: s.payment,
          source: 'panel',
        }));
        const { paid } = monthTotals(sessions, '2026-11');
        const sum = Object.values(paid.byMethod).reduce((a, b) => a + b, 0);
        expect(sum).toBe(paid.cents);
        expect(Object.values(paid.byMethod).every((cents) => cents >= 0)).toBe(true);
      }),
    );
  });

  it('keeps ids that are also Object property names apart from Object itself', () => {
    const base = novemberSessions.find((s) => s.payment !== null)!;
    const totals = monthTotals([{ ...base, payment: 'constructor' }, { ...base, id: 'x', payment: 'valueOf' }], base.date.slice(0, 7));
    expect({ ...totals.paid.byMethod }).toEqual({ constructor: base.priceCents, valueOf: base.priceCents });
    const own = [{ id: 'tostring', label: 'toString', enabled: true }, { id: 'hasOwnProperty', label: 'hasOwnProperty', enabled: true }];
    expect(methodRows(own, monthTotals([], '2026-11').paid.byMethod).map((r) => r.cents)).toEqual([0, 0]);
  });

  it('counts a method that is no longer in her list', () => {
    const base = novemberSessions.find((s) => s.payment !== null)!;
    const totals = monthTotals([{ ...base, payment: 'paypal' }], base.date.slice(0, 7));
    expect(totals.paid.byMethod).toEqual({ paypal: base.priceCents });
  });
});

describe('methodRows', () => {
  const methods = [
    { id: 'card', label: 'Tarjeta', enabled: true },
    { id: 'cash', label: 'Efectivo', enabled: false },
    { id: 'bizum', label: 'Bizum', enabled: false },
  ];

  it('lists her enabled methods in her order, switched-off ones only while they have money, and unknown ids last', () => {
    expect(methodRows(methods, { cash: 500, paypal: 300 })).toEqual([
      { id: 'card', label: 'Tarjeta', cents: 0 },
      { id: 'cash', label: 'Efectivo', cents: 500 },
      { id: 'paypal', label: 'paypal', cents: 300 },
    ]);
  });

  it('shows every euro paid in some row', () => {
    fc.assert(
      fc.property(fc.dictionary(fc.constantFrom('card', 'cash', 'bizum', 'x', 'y'), fc.integer({ min: 0, max: 10_000 })), (byMethod) => {
        const shown = methodRows(methods, byMethod).reduce((sum, row) => sum + row.cents, 0);
        expect(shown).toBe(Object.values(byMethod).reduce((a, b) => a + b, 0));
      }),
    );
  });
});
