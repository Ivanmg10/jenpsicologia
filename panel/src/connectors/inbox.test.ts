import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { InboxEvent } from '../../supabase/functions/_shared/contract';
import type { Session } from '../domain/types';
import { samplePatients, sampleSessions } from '../sample';
import { guessPatient, inboxItems, inboxWindow, linkChange } from './inbox';

const event = (over: Partial<InboxEvent>): InboxEvent => ({ id: 'ev', date: '2026-11-23', time: '09:00', minutes: 60, title: '', ...over });

describe('calendar inbox', () => {
  it('looks from the 1st of last month to a week ahead', () => {
    expect(inboxWindow('2026-11-24')).toEqual({ from: '2026-10-01', to: '2026-12-01' });
    expect(inboxWindow('2027-01-05')).toEqual({ from: '2026-12-01', to: '2027-01-12' });
  });

  it('names the patient the title names, accents and case aside', () => {
    expect(guessPatient('lucia fernandez', samplePatients)?.name).toBe('Lucía Fernández Ortega');
    expect(guessPatient('Sesión con Pablo', samplePatients)?.name).toBe('Pablo Sánchez Rubio');
    expect(guessPatient('Dentista', samplePatients)).toBeNull();
  });

  it('never guesses between two patients with the same first name (property)', () => {
    fc.assert(
      fc.property(fc.constantFrom(...samplePatients.filter((p) => p.status === 'active')), fc.string(), (p, extra) => {
        const twin = { ...p, id: 'twin', name: p.name };
        expect(guessPatient(`${p.name.split(' ')[0]} ${extra}`, [p, twin])).toBeNull();
      }),
    );
  });

  it('drops events a session owns and offers Enlazar for a session at the same time', () => {
    const s = sampleSessions.find((x) => x.status === 'upcoming')!;
    const items = inboxItems(
      [event({ id: 'mine', date: s.date, time: s.time, title: 'Otra cosa' }), event({ id: 'owned' }), event({ id: 'free', title: 'Marta' })],
      [...sampleSessions, { ...s, id: 'linked', gcalEventId: 'owned' }],
      samplePatients,
    );
    expect(items.map((i) => [i.event.id, i.match?.id ?? null, i.patient?.id ?? null])).toEqual([
      ['mine', s.id, s.patientId],
      ['free', null, 'marta'],
    ]);
  });

  it('never offers Enlazar with an informe: it is no appointment, even one recorded with a time', () => {
    const informe = { ...sampleSessions[0], id: 'inf', kind: 'report' as const, date: '2026-11-23', time: '09:00', gcalEventId: undefined };
    const [item] = inboxItems([event({ date: '2026-11-23', time: '09:00' })], [informe], samplePatients);
    expect(item.match).toBeNull();
  });
});

describe('Enlazar with sessions without a time (the Notion import brings them so)', () => {
  const day = '2026-12-02';
  const session = (id: string, patientId: string, over: Partial<Session> = {}): Session => ({
    id, patientId, date: day, time: '', modality: 'online', priceCents: 6000, status: 'upcoming', payment: null, source: 'notion', ...over,
  });
  const read = (items: ReturnType<typeof inboxItems>) => items.map((i) => [i.event.id, i.match?.id ?? null, i.choices.map((c) => c.id), i.patient?.id ?? null]);

  it("matches the day's session without a time whose patient the title names", () => {
    const sessions = [session('n-lucia', 'lucia'), session('n-pablo', 'pablo')];
    const items = inboxItems([event({ id: 'e1', date: day, time: '17:00', title: 'Pablo Sánchez' })], sessions, samplePatients);
    expect(read(items)).toEqual([['e1', 'n-pablo', [], 'pablo']]);
  });

  it("offers the day's only session without a time as a choice, never a ready match, when the title names nobody", () => {
    const items = inboxItems([event({ id: 'e1', date: day, time: '12:00', title: 'Dentista' })], [session('n-lucia', 'lucia')], samplePatients);
    expect(read(items)).toEqual([['e1', null, ['n-lucia'], null]]);
  });

  it('gives a session to the event whose title names its patient, whatever order Google lists the events in', () => {
    const lucia10 = session('t-lucia', 'lucia', { time: '10:00' });
    const named = event({ id: 'named', date: day, time: '10:00', title: 'Lucía Fernández' });
    const block = event({ id: 'block', date: day, time: '10:00', title: 'Bloqueo consulta' });
    for (const order of [[block, named], [named, block]]) {
      const byId = Object.fromEntries(inboxItems(order, [lucia10], samplePatients).map((i) => [i.event.id, i.match?.id ?? null]));
      expect(byId).toEqual({ named: 't-lucia', block: null });
    }
  });

  it('offers a picker, not a guess, when several sessions that day have no time and the title names none of them', () => {
    const sessions = [session('n-lucia', 'lucia'), session('n-pablo', 'pablo')];
    const items = inboxItems([event({ id: 'e1', date: day, time: '17:00', title: 'Consulta' })], sessions, samplePatients);
    expect(read(items)).toEqual([['e1', null, ['n-lucia', 'n-pablo'], null]]);
  });

  it('offers a picker when two unnamed events want the one session without a time', () => {
    const items = inboxItems(
      [event({ id: 'e1', date: day, time: '10:00', title: 'Consulta' }), event({ id: 'e2', date: day, time: '12:00', title: 'Cita' })],
      [session('n-lucia', 'lucia')],
      samplePatients,
    );
    expect(read(items)).toEqual([
      ['e1', null, ['n-lucia'], null],
      ['e2', null, ['n-lucia'], null],
    ]);
  });

  it('leaves to the named event the session its title names, and the rest to the unnamed one', () => {
    const sessions = [session('n-lucia', 'lucia'), session('n-pablo', 'pablo')];
    const items = inboxItems([event({ id: 'e1', date: day, time: '10:00', title: 'Consulta' }), event({ id: 'e2', date: day, time: '12:00', title: 'Lucía' })], sessions, samplePatients);
    expect(read(items)).toEqual([
      ['e1', null, ['n-pablo'], null],
      ['e2', 'n-lucia', [], 'lucia'],
    ]);
  });

  it('does not link a title naming another patient: that is her new session to register', () => {
    const items = inboxItems([event({ id: 'e1', date: day, time: '17:00', title: 'Marta' })], [session('n-lucia', 'lucia')], samplePatients);
    expect(read(items)).toEqual([['e1', null, [], 'marta']]);
  });

  it("follows the title over the hour: Lucía's event links Lucía's session, not another patient's at the same time", () => {
    const sessions = [session('timed', 'pablo', { time: '17:00' }), session('n-lucia', 'lucia')];
    const items = inboxItems([event({ id: 'e1', date: day, time: '17:00', title: 'Lucía' })], sessions, samplePatients);
    expect(read(items)).toEqual([['e1', 'n-lucia', [], 'lucia']]);
  });

  it("never links a named event to another patient's session at that hour when the named one has none that day", () => {
    const items = inboxItems([event({ id: 'e1', date: day, time: '17:00', title: 'Marta' })], [session('timed', 'pablo', { time: '17:00' })], samplePatients);
    expect(read(items)).toEqual([['e1', null, [], 'marta']]);
  });

  it('still takes the session at the same hour when the title names nobody', () => {
    const items = inboxItems([event({ id: 'e1', date: day, time: '17:00', title: 'Consulta' })], [session('timed', 'pablo', { time: '17:00' })], samplePatients);
    expect(read(items)).toEqual([['e1', 'timed', [], 'pablo']]);
  });

  it('never matches a report, a session with an event, or another day', () => {
    const sessions = [
      session('report', 'lucia', { kind: 'report' }),
      session('linked', 'lucia', { gcalEventId: 'elsewhere' }),
      session('tomorrow', 'lucia', { date: '2026-12-03' }),
      session('timed-report', 'lucia', { time: '17:00', kind: 'report' }),
    ];
    const items = inboxItems([event({ id: 'e1', date: day, time: '17:00', title: 'Consulta' })], sessions, samplePatients);
    expect(read(items)).toEqual([['e1', null, [], null]]);
  });

  it('links a session without a time and gives it the event\'s time; Deshacer restores both', () => {
    const before = session('n-lucia', 'lucia');
    const { change, undo } = linkChange(before, event({ id: 'e1', date: day, time: '17:00' }));
    expect(change).toEqual({ gcalEventId: 'e1', time: '17:00' });
    expect({ ...before, ...change, ...undo }).toEqual({ ...before, gcalEventId: undefined });
    expect(linkChange(session('timed', 'lucia', { time: '16:00' }), event({ id: 'e1', date: day, time: '17:00' })).change).toEqual({ gcalEventId: 'e1' });
  });

  it('never offers one session as the match of two events (property)', () => {
    const slot = fc.record({ date: fc.constantFrom(day, '2026-12-03'), time: fc.constantFrom('', '10:00', '17:00'), patientId: fc.constantFrom('lucia', 'pablo', 'marta') });
    const ev = fc.record({ date: fc.constantFrom(day, '2026-12-03'), time: fc.constantFrom('10:00', '17:00'), title: fc.constantFrom('', 'Lucía', 'Pablo', 'Marta', 'Consulta') });
    fc.assert(
      fc.property(fc.array(slot, { maxLength: 6 }), fc.array(ev, { maxLength: 6 }), (slots, evs) => {
        const sessions = slots.map((s, i) => session(`s${i}`, s.patientId, { date: s.date, time: s.time }));
        const items = inboxItems(evs.map((e, i) => event({ id: `e${i}`, ...e })), sessions, samplePatients);
        const matched = items.map((i) => i.match?.id).filter(Boolean);
        expect(new Set(matched).size).toBe(matched.length);
        for (const i of items) {
          if (i.match) expect(i.match.date).toBe(i.event.date);
          if (i.match?.time) expect(i.match.time).toBe(i.event.time);
          for (const c of i.choices) expect([c.date, c.time]).toEqual([i.event.date, '']);
          expect(i.match && i.choices.length).toBeFalsy();
        }
      }),
    );
  });
});
