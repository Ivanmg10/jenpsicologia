import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { spanishDniIsValid } from '../domain/dni';
import { buildMonthInvoices, type InvoiceRun } from '../domain/invoices';
import { nextSequence } from '../domain/numbering';
import { isBillable, sinceDay } from '../domain/sessions';
import { monthTotals } from '../domain/totals';
import type { Invoice, Patient } from '../domain/types';
import type { AppData } from './index';
import { seed } from './seed';

/** Local noon on an ISO date, as the panel would see it. */
const on = (date: string, hour = 12) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, hour);
};
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const monthBefore = (date: string) => {
  const [y, m] = date.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};
const invoicesOf = (run: InvoiceRun): Invoice[] => {
  if (run.status === 'blocked') throw new Error(`blocked: ${JSON.stringify(run.blocking)}`);
  return run.invoices;
};
/** The DNIs she types in at the month close. */
const withDnis = (patients: Patient[]): Patient[] =>
  patients.map((p) => (p.dni || p.tutor ? p : { ...p, dni: `${String(p.number).padStart(8, '0')}${'TRWAGMYFPDXBNJZSQVHLCKE'[p.number % 23]}` }));

/** Everything that must hold for the practice seeded on `today`. */
function expectConsistent(data: AppData, today: string) {
  const lastMonth = monthBefore(today);
  const { patients, sessions, invoices, settings } = data;
  const byId = new Map(patients.map((p) => [p.id, p]));

  // Sessions: held before today, booked from today up to six weeks ahead, on her hours, one per slot.
  for (const s of sessions) {
    expect(s.date < today ? ['done', 'noShow'] : ['upcoming']).toContain(s.status);
    if (s.status !== 'done') expect(s.payment).toBeNull();
    expect(s.date <= addDays(today, 42)).toBe(true);
    expect(s.date >= sinceDay(byId.get(s.patientId)!.since)!).toBe(true);
    const weekday = ((new Date(`${s.date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
    expect(settings.hours.days.some((d) => d.weekday === weekday && d.start <= s.time && s.time < d.end)).toBe(true);
  }
  expect(new Set(sessions.map((s) => `${s.date} ${s.time}`)).size).toBe(sessions.length);

  // Invoices: every month before last, once each; nothing from last month on.
  const months = [...new Set(sessions.map((s) => s.date.slice(0, 7)))].filter((m) => m < lastMonth);
  expect(invoices.every((i) => i.month < lastMonth)).toBe(true);
  for (const month of months) {
    const ofMonth = invoices.filter((i) => i.month === month);
    const billedPatients = new Set(sessions.filter((s) => s.date.startsWith(month) && isBillable(s)).map((s) => s.patientId));
    expect(ofMonth.map((i) => i.patientId).sort()).toEqual([...billedPatients].sort());
    expect(ofMonth.reduce((sum, i) => sum + i.totalCents, 0)).toBe(monthTotals(sessions, month).expected.cents);
  }

  // No session billed twice, and every billable session of an invoiced month billed once, on its own month.
  const billed = invoices.flatMap((i) => i.lines.map((line) => ({ id: line.sessionId, month: i.month, patientId: i.patientId })));
  expect(new Set(billed.map((b) => b.id)).size).toBe(billed.length);
  const sessionsById = new Map(sessions.map((s) => [s.id, s]));
  for (const b of billed) {
    const session = sessionsById.get(b.id ?? '');
    expect(session && isBillable(session) && session.date.startsWith(b.month) && session.patientId === b.patientId).toBe(true);
  }
  const billable = sessions.filter((s) => isBillable(s) && s.date.slice(0, 7) < lastMonth);
  expect(billed.length).toBe(billable.length);

  // Gapless numbers per year, in issue order, and the series ends where the last invoice left it.
  for (const year of new Set(invoices.map((i) => i.year))) {
    const ofYear = invoices.filter((i) => i.year === year);
    expect(ofYear.map((i) => i.sequence)).toEqual(ofYear.map((_, index) => index + 1));
    expect(ofYear.every((i) => i.number === `${year}-${String(i.sequence).padStart(3, '0')}` && i.series === 'general')).toBe(true);
  }
  const last = invoices.at(-1);
  expect(settings.numbering.last).toEqual(last ? { year: last.year, sequence: last.sequence } : null);
}

describe('seed on the design day (lunes 23 de noviembre de 2026)', () => {
  const today = '2026-11-23';
  const data = seed(on(today));
  const session = (patientId: string, date: string) => data.sessions.find((s) => s.patientId === patientId && s.date === date);

  it('is consistent', () => expectConsistent(data, today));

  it('has ten active patients, one in follow-up and Irene, finished', () => {
    expect(data.patients.filter((p) => p.status === 'active')).toHaveLength(10);
    expect(data.patients.filter((p) => p.status === 'followUp').map((p) => p.id)).toEqual(['elena']);
    expect(data.patients.filter((p) => p.status === 'ended').map((p) => p.name)).toEqual(['Irene Campos Rey']);
  });

  it('has a few of her own tasks, one due today', () => {
    expect(data.tasks.filter((t) => !t.done && t.due === today)).toHaveLength(1);
    expect(data.tasks.some((t) => t.done)).toBe(true);
  });

  it('leaves only Clara and Raúl without a DNI', () => {
    const missing = data.patients.filter((p) => !(p.tutor ?? p).dni).map((p) => p.id);
    expect(missing.sort()).toEqual(['clara', 'raul']);
    for (const p of data.patients) {
      const dni = (p.tutor ?? p).dni;
      if (dni) expect(spanishDniIsValid(dni)).toBe(true);
    }
  });

  it('puts the weekly slots where the design has them', () => {
    expect(session('raul', today)).toMatchObject({ time: '19:00', status: 'upcoming', note: 'Primera sesión' });
    expect(data.sessions.filter((s) => s.patientId === 'raul' && s.date < today)).toEqual([]);
    expect(session('lucia', today)).toMatchObject({ time: '16:00', status: 'upcoming' });
    expect(session('elena', '2026-11-25')?.time).toBe('10:00');
    expect(session('elena', '2026-11-18')).toBeUndefined();
    expect(session('marta', '2026-11-19')?.time).toBe('16:00');
    expect(session('marta', '2026-11-26')).toBeUndefined();
    expect(data.sessions.filter((s) => s.patientId === 'irene').every((s) => s.date <= '2026-06-30')).toBe(true);
  });

  it('leaves five recent sessions unpaid and the rest paid with each patient’s method', () => {
    const unpaid = data.sessions.filter((s) => s.status === 'done' && s.payment === null);
    expect(unpaid).toHaveLength(5);
    expect(unpaid.every((s) => s.date >= addDays(today, -35))).toBe(true);
    const paid = data.sessions.filter((s) => s.status === 'done' && s.payment !== null);
    expect(paid.every((s) => s.payment === data.patients.find((p) => p.id === s.patientId)?.defaultPayment)).toBe(true);
  });

  it('has an occasional no-show, one of them last month', () => {
    const noShows = data.sessions.filter((s) => s.status === 'noShow');
    expect(noShows.length).toBeGreaterThan(0);
    expect(noShows.length).toBeLessThan(data.sessions.length / 10);
    expect(noShows.some((s) => s.date.startsWith('2026-10'))).toBe(true);
  });

  it('books six weeks ahead', () => {
    expect(data.sessions.at(-1)?.date).toBe('2027-01-04');
  });

  it('has invoice history up to September and October open to close', () => {
    expect(data.invoices.at(-1)?.month).toBe('2026-09');
    expect(data.invoices.some((i) => i.month === '2026-10')).toBe(false);
    expect(data.invoices.every((i) => i.issuer.taxId === '12345678Z' && i.legalText === data.settings.legalText)).toBe(true);
  });

  it('holds her rectificativas series from the start, unused, so issue_invoices finds it stored', () => {
    expect(data.settings.rectificationNumbering).toEqual({ ...data.settings.numbering, prefix: 'R', last: null });
  });

  it('closing October asks for Clara’s DNI, then numbers on from the history', () => {
    const blocked = buildMonthInvoices(data.patients, data.sessions, '2026-10', data.settings, '2026-10-31');
    expect(blocked.status === 'blocked' && blocked.blocking).toEqual([{ kind: 'missingTaxId', patientId: 'clara', billTo: 'Clara Iglesias Prieto' }]);
    const issued = invoicesOf(buildMonthInvoices(withDnis(data.patients), data.sessions, '2026-10', data.settings, '2026-10-31'));
    expect(issued[0].number).toBe(`2026-${String(data.settings.numbering.last!.sequence + 1).padStart(3, '0')}`);
  });

  it('carries her public details and defaults', () => {
    expect(data.settings.fiscal).toEqual({
      name: 'Jennifer Márquez García',
      taxId: '12345678Z',
      address: 'Calle Dr. Alonso de Espejo 10, 30007 Murcia',
      licence: 'MU05251',
      profession: 'Psicóloga General Sanitaria',
      email: 'jenmarquezpsicologia@gmail.com',
    });
    // Her account is hers to type in Ajustes; the test version never invents one.
    expect(data.settings.fiscal.iban).toBeUndefined();
    expect(data.settings.prices).toEqual({ online: 6000, inPerson: 6000 });
    expect(data.settings.clinic).toBeNull();
    expect(data.settings.theme).toBe('auto');
    expect(data.settings.hours.days.filter((d) => d.weekday === 2)).toEqual([
      { weekday: 2, start: '10:00', end: '13:00' },
      { weekday: 2, start: '16:00', end: '20:00' },
    ]);
  });
});

describe('seed', () => {
  it('builds the same practice all day long, and another one the next day', () => {
    expect(seed(on('2026-11-23', 0))).toEqual(seed(on('2026-11-23', 23)));
    expect(seed(on('2026-11-24'))).not.toEqual(seed(on('2026-11-23')));
  });

  it('works across a year boundary (5 January 2027)', () => {
    const today = '2027-01-05';
    const data = seed(on(today));
    expectConsistent(data, today);
    expect(data.invoices.at(-1)?.month).toBe('2026-11');
    expect(data.settings.numbering.last?.year).toBe(2026);
    const december = invoicesOf(buildMonthInvoices(withDnis(data.patients), data.sessions, '2026-12', data.settings, '2026-12-31'));
    expect(december.map((i) => i.year)).toEqual(december.map(() => 2026));
    expect(december[0].sequence).toBe(data.settings.numbering.last!.sequence + 1);
    expect(nextSequence({ ...data.settings.numbering, last: { year: 2026, sequence: december.at(-1)!.sequence } }, 2027)).toBe(1);
  });

  it('holds together on any day', () => {
    fc.assert(
      fc.property(fc.date({ min: new Date(2025, 0, 1), max: new Date(2030, 11, 31), noInvalidDate: true }), (date) => {
        const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        expectConsistent(seed(date), today);
      }),
      { numRuns: 40 },
    );
  });
});
