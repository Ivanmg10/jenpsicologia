import { describe, expect, it } from 'vitest';
import { defaultCalendarChoices, sessionEventId, type CalendarChoices } from '../calendarEvent.ts';
import * as g from '../fixtures/google.ts';
import { memoryDb, OWNER, providers, reply } from '../testing.ts';
import type { Job } from '../types.ts';
import { GoogleCalendar } from './calendar.ts';
import { syncSessionEvent } from './sync.ts';

const API = 'https://www.googleapis.com/calendar/v3';
const job = (id = 's-1'): Job => ({ id: 1, owner: OWNER, provider: 'google', entity: 'session', entity_id: id, op: 'upsert', attempts: 0 });

function setup(routes: Parameters<typeof providers>[0], choices: Partial<CalendarChoices> = {}) {
  const m = memoryDb();
  m.put('patient', { id: 'lucia', name: 'Lucía Fernández Ortega' });
  m.put('session', { id: 's-1', patientId: 'lucia', date: '2026-11-25', time: '10:00' });
  const p = providers(routes);
  const ctx = {
    owner: OWNER,
    db: m.db,
    api: new GoogleCalendar(p.fetch, API, { token: async () => 'tok', renew: async () => 'tok' }),
    choices: { ...defaultCalendarChoices, ...choices },
    sessionMinutes: 50,
    timeZone: async () => 'Europe/Madrid',
    now: () => ({ date: '2026-11-24', time: '12:00' }),
  };
  return { m, p, ctx, run: () => syncSessionEvent(job(), ctx) };
}

const ok = (body: unknown = {}) => reply(body);

describe('calendar-drain, one session', () => {
  it('creates the event in her main calendar with the id the session always gets, and links it', async () => {
    const { m, p, run } = setup([{ method: 'POST', path: /\/calendars\/primary\/events$/, reply: ok() }]);
    await run();
    const id = await sessionEventId(OWNER, 's-1');
    expect(p.calls).toHaveLength(1);
    expect(p.calls[0].body).toMatchObject({ id, summary: 'Sesión · L. F. O.', start: { dateTime: '2026-11-25T10:00:00', timeZone: 'Europe/Madrid' } });
    expect(m.link('google', 'session', 's-1')).toMatchObject({ external_id: id, meta: { calendar: 'primary', created: true } });
  });

  it('on a retry after a lost response, finds the event it made instead of doubling it', async () => {
    const { m, p, run } = setup([
      { method: 'POST', path: /\/events$/, reply: reply(g.duplicate, 409) },
      { method: 'PATCH', path: /\/events\/eden[0-9a-f]+$/, reply: ok() },
    ]);
    await run();
    expect(p.calls.map((c) => c.method)).toEqual(['POST', 'PATCH']);
    expect(p.calls[1].body).toMatchObject({ status: 'confirmed' });
    expect(m.link('google', 'session', 's-1')?.meta.created).toBe(true);
  });

  it('costs no call when nothing the event shows changed, and patches when it did', async () => {
    const { m, p, run } = setup([
      { method: 'POST', path: /\/events$/, reply: ok() },
      { method: 'PATCH', path: /\/events\/eden/, reply: ok() },
    ]);
    await run();
    await run();
    expect(p.calls).toHaveLength(1);
    m.put('session', { id: 's-1', patientId: 'lucia', date: '2026-11-25', time: '11:00', payment: 'cash' });
    await run();
    expect(p.calls.map((c) => c.method)).toEqual(['POST', 'PATCH']);
    expect(p.calls[1].body).toMatchObject({ start: { dateTime: '2026-11-25T11:00:00' } });
  });

  it('writes a new event when hers was removed in Google', async () => {
    const { m, p, run } = setup([
      { method: 'PATCH', path: /\/events\/gone$/, reply: reply(g.notFound, 404) },
      { method: 'POST', path: /\/events$/, reply: ok() },
    ]);
    await m.db.saveLink(OWNER, 'google', { entity: 'session', entity_id: 's-1', external_id: 'gone', meta: { calendar: 'primary', hash: 'old', created: true } });
    await run();
    expect(p.calls.map((c) => c.method)).toEqual(['PATCH', 'POST']);
    expect(m.link('google', 'session', 's-1')?.external_id).toBe(await sessionEventId(OWNER, 's-1'));
  });

  it('removes the event of a deleted session, also when Google already had (410)', async () => {
    const { m, p, run } = setup([{ method: 'DELETE', path: /\/events\/ev1$/, reply: reply(g.deleted, 410) }]);
    await m.db.saveLink(OWNER, 'google', { entity: 'session', entity_id: 's-1', external_id: 'ev1', meta: { calendar: 'primary' } });
    m.drop('session', 's-1');
    await run();
    expect(p.calls).toHaveLength(1);
    expect(m.link('google', 'session', 's-1')).toBeUndefined();
  });

  it('writes nothing for a new session when "Crear el evento al guardar" is off', async () => {
    const { m, p, run } = setup([], { createOnSave: false });
    await run();
    expect(p.calls).toHaveLength(0);
    expect(m.link('google', 'session', 's-1')).toBeUndefined();
  });

  it('adds no event of its own for a session imported from Notion: her calendar already has that appointment', async () => {
    const { m, p, run } = setup([]);
    m.put('session', { id: 's-1', patientId: 'lucia', date: '2026-11-25', time: '', source: 'notion', status: 'done' });
    await run();
    expect(p.calls).toHaveLength(0);
    expect(m.link('google', 'session', 's-1')).toBeUndefined();
  });

  it('never makes an event for an informe: it is no appointment', async () => {
    const { m, p, run } = setup([]);
    m.put('session', { id: 's-1', patientId: 'lucia', kind: 'report', date: '2026-11-25', time: '', status: 'done' });
    await run();
    expect(p.calls).toHaveLength(0);
    expect(m.link('google', 'session', 's-1')).toBeUndefined();
  });

  it('takes an event an informe somehow has out of her calendar, and only unmarks one of hers', async () => {
    const panel = setup([{ method: 'DELETE', path: /\/events\/ev1$/, reply: reply({}, 204) }]);
    await panel.m.db.saveLink(OWNER, 'google', { entity: 'session', entity_id: 's-1', external_id: 'ev1', meta: { calendar: 'primary', hash: 'h', created: true } });
    panel.m.put('session', { id: 's-1', patientId: 'lucia', kind: 'report', date: '2026-11-25', time: '' });
    await panel.run();
    expect(panel.p.calls.map((c) => c.method)).toEqual(['DELETE']);
    expect(panel.m.link('google', 'session', 's-1')).toBeUndefined();

    const hers = setup([{ method: 'PATCH', path: /\/events\/handmade1$/, reply: ok() }]);
    await hers.m.db.saveLink(OWNER, 'google', { entity: 'session', entity_id: 's-1', external_id: 'handmade1', meta: { calendar: 'primary', created: false } });
    hers.m.put('session', { id: 's-1', patientId: 'lucia', kind: 'report', date: '2026-11-25', time: '', gcalEventId: 'handmade1' });
    await hers.run();
    expect(hers.p.calls.map((c) => [c.method, c.body])).toEqual([['PATCH', { extendedProperties: { private: { edenSession: null } } }]]);
    expect(hers.m.link('google', 'session', 's-1')).toBeUndefined();
  });

  it('still adopts her event when she links an imported session with Enlazar', async () => {
    const { m, p, run } = setup([{ method: 'PATCH', path: /\/calendars\/primary\/events\/her-event$/, reply: ok() }]);
    m.put('session', { id: 's-1', patientId: 'lucia', date: '2026-11-25', time: '', source: 'notion', gcalEventId: 'her-event' });
    await run();
    expect(p.calls).toHaveLength(1);
    expect(m.link('google', 'session', 's-1')).toMatchObject({ external_id: 'her-event', meta: { created: false } });
  });

  it('takes the coming sessions of an archived patient out of her calendar, and keeps past ones', async () => {
    const { m, p, ctx, run } = setup([{ method: 'DELETE', path: /\/events\/ev1$/, reply: reply({}, 204) }]);
    m.put('patient', { id: 'lucia', name: 'Lucía Fernández Ortega', archived: true });
    await m.db.saveLink(OWNER, 'google', { entity: 'session', entity_id: 's-1', external_id: 'ev1', meta: { calendar: 'primary', hash: 'h', created: true } });
    await run();
    await run();
    expect(p.calls.map((c) => c.method)).toEqual(['DELETE']);
    expect(m.link('google', 'session', 's-1')).toMatchObject({ external_id: 'ev1', meta: { removed: true } });
    // Earlier today and before: past, so the event stays (this PATCH has no route: it is the normal resync).
    for (const [id, date, time] of [['s-0', '2026-11-02', '10:00'], ['s-today', '2026-11-24', '09:00']]) {
      m.put('session', { id, patientId: 'lucia', date, time });
      await m.db.saveLink(OWNER, 'google', { entity: 'session', entity_id: id, external_id: `ev-${id}`, meta: { calendar: 'primary' } });
      await expect(syncSessionEvent(job(id), ctx)).rejects.toThrow(/unexpected PATCH/);
    }
  });

  it('brings the same event back when she restores the patient, also with "Crear el evento al guardar" off', async () => {
    const { m, p, ctx, run } = setup([
      { method: 'POST', path: /\/calendars\/primary\/events$/, reply: ok() },
      { method: 'DELETE', path: /\/events\/eden[0-9a-f]+$/, reply: reply({}, 204) },
      { method: 'PATCH', path: /\/calendars\/primary\/events\/eden[0-9a-f]+$/, reply: ok() },
    ]);
    const id = await sessionEventId(OWNER, 's-1');
    await run();
    m.put('patient', { id: 'lucia', name: 'Lucía Fernández Ortega', archived: true });
    await run();
    ctx.choices.createOnSave = false;
    m.put('patient', { id: 'lucia', name: 'Lucía Fernández Ortega', archived: false });
    await run();
    expect(p.calls.map((c) => `${c.method} ${c.url.pathname.split('/').pop()}`)).toEqual(['POST events', `DELETE ${id}`, `PATCH ${id}`]);
    expect(p.calls[2].body).toMatchObject({ status: 'confirmed', summary: 'Sesión · L. F. O.' });
    expect(m.link('google', 'session', 's-1')).toMatchObject({ external_id: id, meta: { created: true } });
    expect(m.link('google', 'session', 's-1')?.meta.removed).toBeUndefined();
  });

  it('writes no new event for a session of an archived patient, past or to come', async () => {
    const { m, p, run } = setup([]);
    m.put('patient', { id: 'lucia', name: 'Lucía Fernández Ortega', archived: true });
    await run();
    m.put('session', { id: 's-1', patientId: 'lucia', date: '2026-11-24', time: '09:00' });
    await run();
    expect(p.calls).toHaveLength(0);
    expect(m.link('google', 'session', 's-1')).toBeUndefined();
  });

  it('keeps a removed event out while the patient stays archived, also once its day has passed', async () => {
    const { m, p, run } = setup([]);
    m.put('patient', { id: 'lucia', name: 'Lucía Fernández Ortega', archived: true });
    m.put('session', { id: 's-1', patientId: 'lucia', date: '2026-11-02', time: '10:00' });
    await m.db.saveLink(OWNER, 'google', { entity: 'session', entity_id: 's-1', external_id: 'ev1', meta: { calendar: 'primary', removed: true } });
    await run();
    expect(p.calls).toHaveLength(0);
  });

  it('adopts the event she linked from the inbox with her title and times, and removes the copy the panel had made', async () => {
    const { m, p, run } = setup([
      { method: 'DELETE', path: /\/events\/eden/, reply: reply({}, 204) },
      { method: 'PATCH', path: /\/events\/handmade1$/, reply: ok() },
    ]);
    const own = await sessionEventId(OWNER, 's-1');
    await m.db.saveLink(OWNER, 'google', { entity: 'session', entity_id: 's-1', external_id: own, meta: { calendar: 'primary', created: true } });
    m.put('session', { id: 's-1', patientId: 'lucia', date: '2026-11-25', time: '10:00', gcalEventId: 'handmade1' });
    await run();
    expect(p.calls.map((c) => `${c.method} ${c.url.pathname.split('/').pop()}`)).toEqual([`DELETE ${own}`, 'PATCH handmade1']);
    // Only the panel's marker: her title, times and the rest stay hers.
    expect(p.calls[1].body).toEqual({ extendedProperties: { private: { edenSession: 's-1' } } });
    expect(m.link('google', 'session', 's-1')).toMatchObject({ external_id: 'handmade1', meta: { created: false } });
  });

  const hers = async (m: ReturnType<typeof memoryDb>) => {
    m.put('session', { id: 's-1', patientId: 'lucia', date: '2026-11-25', time: '10:00', gcalEventId: 'handmade1' });
    await m.db.saveLink(OWNER, 'google', { entity: 'session', entity_id: 's-1', external_id: 'handmade1', meta: { calendar: 'primary', created: false } });
  };
  const unmarked = { extendedProperties: { private: { edenSession: null } } };

  it('leaves her own event in place when its session goes (Deshacer of Registrar), taking off only the link and the marker', async () => {
    for (const gone of ['session', 'patient'] as const) {
      const { m, p, run } = setup([{ method: 'PATCH', path: /\/events\/handmade1$/, reply: ok() }]);
      await hers(m);
      m.drop(gone, gone === 'session' ? 's-1' : 'lucia');
      await run();
      expect(p.calls.map((c) => [c.method, c.body])).toEqual([['PATCH', unmarked]]);
      expect(m.link('google', 'session', 's-1')).toBeUndefined();
    }
  });

  it('never renames, moves or removes her own event: not when the session changes, her calendar changes or the patient is archived', async () => {
    const { m, p, ctx, run } = setup([]);
    await hers(m);
    m.put('session', { id: 's-1', patientId: 'lucia', date: '2026-11-26', time: '12:00', gcalEventId: 'handmade1' });
    await run();
    ctx.choices.calendar = 'c_8a1b2c3d@group.calendar.google.com';
    await run();
    m.put('patient', { id: 'lucia', name: 'Lucía Fernández Ortega', archived: true });
    await run();
    expect(p.calls).toEqual([]);
    expect(m.link('google', 'session', 's-1')).toMatchObject({ external_id: 'handmade1', meta: { created: false } });
  });

  it('gives her event back when she undoes Enlazar, and the session gets an event of its own', async () => {
    const { m, p, run } = setup([
      { method: 'PATCH', path: /\/events\/handmade1$/, reply: ok() },
      { method: 'POST', path: /\/calendars\/primary\/events$/, reply: ok() },
    ]);
    await hers(m);
    m.put('session', { id: 's-1', patientId: 'lucia', date: '2026-11-25', time: '10:00' });
    await run();
    expect(p.calls.map((c) => c.method)).toEqual(['PATCH', 'POST']);
    expect(p.calls[0].body).toEqual(unmarked);
    expect(m.link('google', 'session', 's-1')).toMatchObject({ external_id: await sessionEventId(OWNER, 's-1'), meta: { created: true } });
  });

  it('moves the event when she picks another calendar', async () => {
    const { m, p, run } = setup(
      [
        { method: 'POST', path: /\/calendars\/primary\/events\/ev1\/move$/, reply: ok() },
        { method: 'PATCH', path: /\/calendars\/c_8a1b2c3d%40group\.calendar\.google\.com\/events\/ev1$/, reply: ok() },
      ],
      { calendar: 'c_8a1b2c3d@group.calendar.google.com' },
    );
    await m.db.saveLink(OWNER, 'google', { entity: 'session', entity_id: 's-1', external_id: 'ev1', meta: { calendar: 'primary', created: true } });
    await run();
    expect(p.calls[0].url.searchParams.get('destination')).toBe('c_8a1b2c3d@group.calendar.google.com');
    expect(m.link('google', 'session', 's-1')?.meta.calendar).toBe('c_8a1b2c3d@group.calendar.google.com');
  });

  it('renews the access token once when Google answers 401', async () => {
    let renewed = 0;
    const p = providers([
      { method: 'POST', path: /\/events$/, reply: reply(g.authError, 401), times: 1 },
      { method: 'POST', path: /\/events$/, reply: ok() },
    ]);
    const api = new GoogleCalendar(p.fetch, API, { token: async () => (renewed ? 'new' : 'old'), renew: async () => String(++renewed) });
    await api.insert('primary', 'edenx', { summary: 's', start: { date: '2026-11-25' }, end: { date: '2026-11-26' }, status: 'confirmed', extendedProperties: { private: { edenSession: 'x' } } });
    expect(renewed).toBe(1);
    expect(p.calls.map((c) => c.headers.get('authorization'))).toEqual(['Bearer old', 'Bearer new']);
  });
});
