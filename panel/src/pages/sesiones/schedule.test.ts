import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { sampleSessions, sampleSettings, samplePatients } from '../../sample';
import type { Session } from '../../domain/types';
import {
  addDays, addMonths, clashes, countText, dropTime, fold, gridTimes, hhmm, isOpen, kindCounts, listTotals, minutes, mondayOf, monthRange,
  nextFreeSlot, parseEuros, recentFirst, rowOf, sessionState, weekday, weeklyDates,
  nextSession, isShownDay, isShownMonth } from './schedule';

const hours = sampleSettings.hours; // Monday to Thursday, 10:00 to 20:00, 60 minutes
const session = (patch: Partial<Session>): Session => ({
  id: 'x', patientId: 'lucia', date: '2026-11-23', time: '10:00', modality: 'online', priceCents: 6000,
  status: 'upcoming', payment: null, source: 'panel', ...patch,
});

describe('calendar arithmetic', () => {
  it('knows weekdays and Mondays across month ends', () => {
    expect(weekday('2026-11-23')).toBe(1);
    expect(weekday('2026-11-29')).toBe(7);
    expect(mondayOf('2026-12-03')).toBe('2026-11-30');
    expect(addDays('2026-11-30', 7)).toBe('2026-12-07');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });

  it('round-trips minutes and HH:MM', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 24 * 60 - 1 }), (m) => minutes(hhmm(m)) === m));
  });

  it('repeats weekly up to and including the last date', () => {
    expect(weeklyDates('2026-11-23', '2026-12-07')).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(weeklyDates('2026-11-23', '2026-11-22')).toEqual([]);
    expect(weeklyDates('2026-11-23', '2026-12-21', 2)).toEqual(['2026-11-23', '2026-12-07', '2026-12-21']);
  });
});

describe('her hours and free slots', () => {
  it('opens only inside her hours, with room for a whole session', () => {
    expect(isOpen(hours, '2026-11-23', '10:00')).toBe(true);
    expect(isOpen(hours, '2026-11-23', '19:30')).toBe(false);
    expect(isOpen(hours, '2026-11-27', '10:00')).toBe(false); // Friday
  });

  it('detects a clash within one session length, not next door', () => {
    const booked = [session({ id: 'a', time: '17:00' })];
    expect(clashes(booked, '2026-11-23', '17:30', 60)).toHaveLength(1);
    expect(clashes(booked, '2026-11-23', '18:00', 60)).toHaveLength(0);
    expect(clashes(booked, '2026-11-23', '17:00', 60, 'a')).toHaveLength(0);
  });

  it('finds the next free slot after now, skipping booked ones and days off', () => {
    const now = new Date(2026, 10, 23, 17, 40); // Monday 17:40
    const booked = [session({ time: '18:00' })];
    expect(nextFreeSlot(booked, hours, now)).toEqual({ date: '2026-11-23', time: '19:00' });
    const lateThursday = new Date(2026, 10, 26, 19, 30);
    expect(nextFreeSlot([], hours, lateThursday)).toEqual({ date: '2026-11-30', time: '10:00' });
    expect(nextFreeSlot([], { ...hours, days: [] }, now)).toBeNull();
  });

  it('never proposes a slot that clashes or lies outside her hours', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 40 }), { maxLength: 30 }), (slots) => {
        const booked = slots.map((n, i) => session({ id: String(i), date: addDays('2026-11-23', Math.floor(n / 10)), time: hhmm(600 + (n % 10) * 60) }));
        const slot = nextFreeSlot(booked, hours, new Date(2026, 10, 23, 9, 0));
        return slot !== null && isOpen(hours, slot.date, slot.time) && clashes(booked, slot.date, slot.time, 60).length === 0;
      }),
    );
  });

  it('stretches the week grid to sessions booked outside her hours', () => {
    const times = gridTimes(hours, [session({ time: '09:00' })]);
    expect(times[0]).toBe('09:00');
    expect(times.at(-1)).toBe('19:00');
    expect(rowOf(times, '17:30')).toBe(8);
  });

  it('moves a dropped session to the row\'s hour keeping its minutes; one without a time takes the hour', () => {
    expect(dropTime(session({ time: '16:30' }), '18:00')).toBe('18:30');
    expect(dropTime(session({ time: '10:00' }), '09:00')).toBe('09:00');
    expect(dropTime(session({ time: '' }), '17:00')).toBe('17:00');
  });

  it('draws one row per hour whatever her session length, so a 16:00 session sits in the 16:00 row', () => {
    const fiftyFive = { ...hours, sessionMinutes: 55 };
    const times = gridTimes(fiftyFive, [session({ time: '16:00' }), session({ time: '18:30' })]);
    expect(times.every((t) => t.endsWith(':00'))).toBe(true);
    expect(times[rowOf(times, '16:00')]).toBe('16:00');
    expect(times[rowOf(times, '18:30')]).toBe('18:00');
  });

  it('stretches the grid to a calendar event outside her hours', () => {
    const times = gridTimes(hours, [{ time: '20:30' }]);
    expect(times[rowOf(times, '20:30')]).toBe('20:00');
  });

  it('reads a month as its first to last day, February and December included', () => {
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('keeps her hours as the grid when a session has no time: it goes in the Sin hora row, not the hours', () => {
    const withUntimed = gridTimes(hours, [session({ time: '' }), session({ time: '09:00' })]);
    expect(withUntimed).toEqual(gridTimes(hours, [session({ time: '09:00' })]));
    expect(gridTimes(hours, [session({ time: '' })])).toEqual(gridTimes(hours, []));
    expect(gridTimes(hours, []).length).toBeGreaterThan(0);
  });
});

describe('session read-outs', () => {
  it('tells paid, unpaid, upcoming and no-show apart', () => {
    expect(sessionState(session({}))).toBe('upcoming');
    expect(sessionState(session({ status: 'done' }))).toBe('unpaid');
    expect(sessionState(session({ status: 'done', payment: 'bizum' }))).toBe('paid');
    expect(sessionState(session({ status: 'noShow' }))).toBe('noShow');
    expect(sessionState(session({ status: 'noShow', noShowBillable: true }))).toBe('unpaid');
  });

  it('totals a list without unbilled no-shows; paid plus pending never exceeds the total', () => {
    const nov = sampleSessions.filter((s) => s.date.startsWith('2026-11'));
    const t = listTotals(nov);
    expect(t.count).toBe(40);
    expect(t.pendingCents).toBe(23_500);
    expect(t.paidCents + t.pendingCents).toBeLessThanOrEqual(t.cents);
  });

  it('parses euro amounts as she types them', () => {
    expect(parseEuros('45')).toBe(4500);
    expect(parseEuros(' 45,5 ')).toBe(4550);
    expect(parseEuros('45.25')).toBe(4525);
    expect(parseEuros('')).toBeNull();
    expect(parseEuros('4a')).toBeNull();
    expect(parseEuros('-5')).toBeNull();
  });

  it('puts the patient seen most recently first, ignores bookings ahead, and leaves out finished ones', () => {
    const order = recentFirst(samplePatients, sampleSessions, '2026-11-20');
    expect(order.some((p) => p.status === 'ended')).toBe(false);
    const last = (id: string) => sampleSessions.filter((s) => s.patientId === id && s.date <= '2026-11-20').map((s) => s.date).sort().at(-1) ?? '';
    for (let i = 1; i < order.length; i++) expect(last(order[i - 1].id) >= last(order[i].id)).toBe(true);
  });

  it('searches without accents or case', () => {
    expect(fold('Lucía ÁLVAREZ')).toBe('lucia alvarez');
  });
});

describe('informes', () => {
  const informe = (patch: Partial<Session> = {}) => session({ id: 'inf', kind: 'report', time: '', status: 'done', priceCents: 15_000, ...patch });

  it('never clash with a session nor take a free slot: an informe is no appointment', () => {
    const booked = [informe({ date: '2026-11-23' }), informe({ id: 'odd', date: '2026-11-23', time: '10:00' })];
    expect(clashes(booked, '2026-11-23', '10:00', 60)).toEqual([]);
    expect(nextFreeSlot(booked, hours, new Date(2026, 10, 23, 9, 0))).toEqual(nextFreeSlot([], hours, new Date(2026, 10, 23, 9, 0)));
  });

  it('add to a list total in money and count apart from sessions', () => {
    const list = [session({ status: 'done' }), session({ id: 'b', status: 'done', payment: 'cash' }), informe(), informe({ id: 'inf-2', payment: 'bizum' })];
    expect(listTotals(list)).toEqual({ count: 2, reports: 2, cents: 42_000, paidCents: 21_000, pendingCents: 21_000 });
    expect(kindCounts(list)).toEqual({ count: 2, reports: 2 });
  });

  it('read as "4 sesiones · 1 informe", an informe alone as itself', () => {
    expect(countText({ count: 4, reports: 1 })).toBe('4 sesiones · 1 informe');
    expect(countText({ count: 1, reports: 2 })).toBe('1 sesión · 2 informes');
    expect(countText({ count: 0, reports: 1 })).toBe('1 informe');
    expect(countText({ count: 0, reports: 0 })).toBe('0 sesiones');
    expect(countText({ count: 1, reports: 0 })).toBe('1 sesión');
  });

  it('count every billable record once, as a session or as an informe (property)', () => {
    const record = fc.record({
      kind: fc.option(fc.constant('report' as const), { nil: undefined }),
      status: fc.constantFrom<Session['status']>('done', 'upcoming', 'noShow'),
      noShowBillable: fc.boolean(),
      priceCents: fc.nat(30_000),
      payment: fc.constantFrom(null, 'cash'),
    });
    fc.assert(
      fc.property(fc.array(record, { maxLength: 30 }), (raw) => {
        const list = raw.map((r, i) => session({ ...r, id: String(i) }));
        const t = listTotals(list);
        const billable = list.filter((s) => s.status !== 'noShow' || s.noShowBillable);
        expect(t.count + t.reports).toBe(billable.length);
        expect(t.cents).toBe(billable.reduce((sum, s) => sum + s.priceCents, 0));
      }),
    );
  });
});

describe('nextSession', () => {
  const at = (id: string, date: string, time: string, status: Session['status'] = 'upcoming') => ({ ...sampleSessions[0], id, date, time, status });
  it('is the next one by date and time: one earlier today has passed', () => {
    const sessions = [at('tomorrow', '2026-11-25', '08:00'), at('evening', '2026-11-24', '18:00'), at('morning', '2026-11-24', '09:00')];
    expect(nextSession(sessions, '2026-11-24', '12:00')?.id).toBe('evening');
    expect(nextSession(sessions, '2026-11-24', '19:00')?.id).toBe('tomorrow');
    expect(nextSession([at('done', '2026-11-24', '18:00', 'done')], '2026-11-24', '12:00')).toBeUndefined();
  });
});

describe('what the URL may open', () => {
  it('opens only real months and days within the calendar years, so a typo never crashes Sesiones', () => {
    for (const ok of ['2026-11', '1900-01', '2999-12']) expect(isShownMonth(ok)).toBe(true);
    for (const bad of [null, '', 'hola', '2026-13', '2026-00', '+010000', '10000-01', '0050-06', '3000-01', '2026-1']) expect(isShownMonth(bad)).toBe(false);
    for (const ok of ['2026-11-30', '2028-02-29']) expect(isShownDay(ok)).toBe(true);
    for (const bad of [null, 'hola', '2026-02-30', '2027-02-29', '+010000-01-01', '9999-12-32', '3000-01-01']) expect(isShownDay(bad)).toBe(false);
  });

  it('counts months across years, also for years below 100', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('0050-06', 1)).toBe('0050-07');
    expect(addMonths('2026-03', -27)).toBe('2023-12');
  });
});
