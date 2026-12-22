import { describe, expect, it } from 'vitest';
import { samplePatients, sampleSessions } from '../../sample';
import { herClinicLines } from '../../domain/clinic';
import type { Clinic, Invoice, Session } from '../../domain/types';
import { backupDue, todo, todoCount } from './todo';

/** A month's patient invoices as Hoy reads them: the sessions they bill. */
const billing = (month: string, sessions: Session[]) =>
  ({ month, kind: 'patient', lines: sessions.filter((s) => s.date.startsWith(month)).map((s) => ({ sessionId: s.id })) }) as Invoice;

describe('Por hacer', () => {
  it('lists the sample practice\'s to-dos on 23 November', () => {
    const t = todo(samplePatients, sampleSessions, [], '2026-11-23');
    expect(t.missingDni.map((p) => p.id).sort()).toEqual(['clara', 'raul']);
    expect(t.unpaid).toEqual({ count: 5, cents: 23_500 });
    expect(t.closeMonth).toBe('2026-10');
    expect(t.backup).toEqual({ last: null });
    expect(todoCount(t)).toBe(4);
  });

  it('drops the month close once last month is invoiced, and in a month with nothing to invoice', () => {
    const october = billing('2026-10', sampleSessions);
    expect(todo(samplePatients, sampleSessions, [october], '2026-11-23').closeMonth).toBeNull();
    expect(todo(samplePatients, sampleSessions, [], '2027-03-01').closeMonth).toBeNull();
  });

  it('says "Hoy toca facturar" on the month\'s last day while it has sessions and no invoices', () => {
    expect(todo(samplePatients, sampleSessions, [], '2026-11-30').closeToday).toBe('2026-11');
    expect(todo(samplePatients, sampleSessions, [], '2026-11-29').closeToday).toBeNull();
    expect(todo(samplePatients, sampleSessions, [billing('2026-11', sampleSessions)], '2026-11-30').closeToday).toBeNull();
    expect(todoCount(todo(samplePatients, sampleSessions, [], '2026-11-30'))).toBe(todoCount(todo(samplePatients, sampleSessions, [], '2026-11-29')) + 1);
  });

  it('asks for no close of a month she invoiced outside the panel', () => {
    expect(todo(samplePatients, sampleSessions, [], '2026-11-23', [], { billedOutsideUntil: '2026-10' }).closeMonth).toBeNull();
    expect(todo(samplePatients, sampleSessions, [], '2026-11-23', [], { billedOutsideUntil: '2026-09' }).closeMonth).toBe('2026-10');
  });

  it('shows the clinic invoice with its deadline, the 15th of the next month, until it is issued or skipped', () => {
    const clinic: Clinic = { enabled: true, name: 'Clínica de ejemplo', taxId: 'B00000000', address: 'Avenida Inventada, 3', lines: herClinicLines(), retentionPercent: 15, numbering: null };
    const settings = { clinic, billedOutsideUntil: '2026-10' };
    const t = todo(samplePatients, sampleSessions, [], '2026-12-02', [], settings);
    expect(t.clinic).toEqual({ month: '2026-11', dueBy: '2026-12-15', late: false });
    expect(todoCount(t)).toBe(todoCount(todo(samplePatients, sampleSessions, [], '2026-12-02', [], { ...settings, clinic: null })) + 1);
    expect(todo(samplePatients, sampleSessions, [{ month: '2026-11', kind: 'clinic', lines: [] } as unknown as Invoice], '2026-12-02', [], settings).clinic).toBeNull();
    expect(todo(samplePatients, sampleSessions, [], '2026-12-02', [], { ...settings, clinicSkipped: ['2026-11'] }).clinic).toBeNull();
    expect(todo(samplePatients, sampleSessions, [], '2026-12-20', [], settings).clinic?.late).toBe(true);
  });

  it('adds a line per calendar event no session owns', () => {
    const event = { id: 'ev1', date: '2026-11-23', time: '08:00', minutes: 60, title: 'Lucía' };
    const t = todo(samplePatients, sampleSessions, [], '2026-11-23', [event, { ...event, id: 'ev2', time: '08:30' }]);
    expect(t.calendar.map((i) => [i.event.id, i.patient?.id])).toEqual([['ev1', 'lucia'], ['ev2', 'lucia']]);
    expect(todoCount(t)).toBe(6);
  });

  it('keeps the events she hid apart, uncounted, for "Ver ocultos"', () => {
    const event = { id: 'ev1', date: '2026-11-23', time: '08:00', minutes: 60, title: 'Lucía' };
    const t = todo(samplePatients, sampleSessions, [], '2026-11-23', [event, { ...event, id: 'ev2', time: '08:30', hidden: true }]);
    expect([t.calendar.map((i) => i.event.id), t.hiddenCalendar.map((i) => i.event.id)]).toEqual([['ev1'], ['ev2']]);
    expect(todoCount(t)).toBe(5);
  });

  it('lists the past days whose session nobody marked, not today\'s nor a report', () => {
    const base = sampleSessions.find((s) => s.status === 'upcoming')!;
    const sessions = [
      { ...base, id: 'past-1', date: '2026-11-20' },
      { ...base, id: 'past-2', date: '2026-10-30' },
      { ...base, id: 'today', date: '2026-11-23' },
      { ...base, id: 'report', date: '2026-11-19', kind: 'report' as const },
    ];
    const t = todo(samplePatients, sessions, [], '2026-11-23');
    expect(t.unmarked).toEqual({ count: 2 });
    expect(todoCount(todo(samplePatients, [{ ...base, id: 'past-1', date: '2026-11-20' }], [], '2026-11-23'))).toBeGreaterThanOrEqual(1);
  });

  it('matches her visible events first: a hidden one never takes the session a visible one names', () => {
    const base = sampleSessions.find((s) => s.status === 'upcoming')!;
    const lucia = { ...base, id: 'n-lucia', patientId: 'lucia', date: '2026-11-24', time: '' };
    const events = [
      { id: 'hidden', date: '2026-11-24', time: '09:00', minutes: 60, title: 'Llamar a Lucía', hidden: true },
      { id: 'visible', date: '2026-11-24', time: '17:00', minutes: 60, title: 'Lucía Fernández' },
    ];
    const t = todo(samplePatients, [lucia], [], '2026-11-23', events);
    expect(t.calendar.map((i) => [i.event.id, i.match?.id ?? null])).toEqual([['visible', 'n-lucia']]);
    expect(t.hiddenCalendar.map((i) => [i.event.id, i.match?.id ?? null])).toEqual([['hidden', null]]);
  });

  it('asks for her copy a month after the last one, on a shorter month\'s last day, and never in an empty panel', () => {
    expect([backupDue('2026-12-22', '2027-01-21'), backupDue('2026-12-22', '2027-01-22')]).toEqual([false, true]);
    expect([backupDue('2027-01-31', '2027-02-27'), backupDue('2027-01-31', '2027-02-28')]).toEqual([false, true]);
    const at = (lastBackup?: string) => todo(samplePatients, sampleSessions, [], '2026-11-23', [], { lastBackup });
    expect(at('2026-10-23').backup).toEqual({ last: '2026-10-23' });
    expect(at('2026-10-24').backup).toBeNull();
    expect(todoCount(at())).toBe(todoCount(at('2026-11-23')) + 1);
    expect(todo([], [], [], '2026-11-23').backup).toBeNull();
  });

  it('is empty when everything is paid and every DNI is there', () => {
    const paid = sampleSessions.map((s) => ({ ...s, status: s.status === 'upcoming' ? ('done' as const) : s.status, payment: s.payment ?? 'cash' as const }));
    const withDni = samplePatients.map((p) => ({ ...p, dni: p.dni ?? '12345678Z' }));
    const t = todo(withDni, paid, [], '2027-03-01', [], { lastBackup: '2027-02-20' });
    expect(todoCount(t)).toBe(0);
    expect(t.unpaid.count).toBe(0);
  });

  it('counts an unpaid informe as a cobro pendiente, and asks to invoice a month that has only an informe', () => {
    const informe: Session = { id: 'inf', patientId: 'lucia', kind: 'report', date: '2027-01-12', time: '', modality: 'online', priceCents: 15_000, status: 'done', payment: null, source: 'panel' };
    const t = todo(samplePatients, [...sampleSessions, informe], [], '2027-02-03');
    expect(t.unpaid).toEqual({ count: 6, cents: 23_500 + 15_000 });
    expect(t.closeMonth).toBe('2027-01');
  });

  it('asks again for a month closed early when she adds a session to it afterwards, never leaving it unbilled', () => {
    // November closed on the 26th with every session until then held; on the 27th she books one more for the 28th.
    const held = sampleSessions.filter((s) => s.date < '2026-11-26').map((s) => (s.status === 'upcoming' ? { ...s, status: 'done' as const } : s));
    const closed = billing('2026-11', held);
    const late: Session = { ...held.find((s) => s.date.startsWith('2026-11'))!, id: 'late', date: '2026-11-28', status: 'done', payment: null };
    expect(todo(samplePatients, held, [closed], '2026-11-30').closeToday).toBeNull();
    expect(todo(samplePatients, [...held, late], [closed], '2026-11-30').closeToday).toBe('2026-11');
    expect(todo(samplePatients, [...held, late], [closed], '2026-12-02').closeMonth).toBe('2026-11');
    expect(todo(samplePatients, [...held, late], [closed, billing('2026-11', [late])], '2026-12-02').closeMonth).toBeNull();
  });
});
