import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { eventTitle, initials, sessionEvent, sessionEventId } from './calendarEvent.ts';

const session = { id: 's-1', date: '2026-11-24', time: '10:00' };

describe('session event', () => {
  it('shows the name or the initials her setting asks for, and nothing else', () => {
    expect(eventTitle('Lucía Fernández Ortega', 'name')).toBe('Sesión · Lucía Fernández Ortega');
    expect(eventTitle('  Lucía   Fernández Ortega ', 'initials')).toBe('Sesión · L. F. O.');
    const body = sessionEvent(session, 'Lucía Fernández Ortega', 'initials', 50, 'Europe/Madrid');
    expect(body).toEqual({
      summary: 'Sesión · L. F. O.',
      start: { dateTime: '2026-11-24T10:00:00', timeZone: 'Europe/Madrid' },
      end: { dateTime: '2026-11-24T10:50:00', timeZone: 'Europe/Madrid' },
      status: 'confirmed',
      extendedProperties: { private: { edenSession: 's-1' } },
    });
    expect(JSON.stringify(body)).not.toMatch(/description|price|note/i);
  });

  it('runs past midnight on the right day, and takes the whole day without a time', () => {
    expect(sessionEvent({ ...session, time: '23:30' }, 'A B', 'name', 60, 'Europe/Madrid').end).toEqual({ dateTime: '2026-11-25T00:30:00', timeZone: 'Europe/Madrid' });
    expect(sessionEvent({ ...session, time: '' }, 'A B', 'name', 60, 'Europe/Madrid')).toMatchObject({ start: { date: '2026-11-24' }, end: { date: '2026-11-25' } });
    expect(initials('Ana')).toBe('A.');
  });

  it('gets the same valid Google event id every time, and a different one per session (property)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.uuid(), fc.string({ minLength: 1 }), fc.string({ minLength: 1 }), async (owner, a, b) => {
        const id = await sessionEventId(owner, a);
        // base32hex: a-v and 0-9, 5 to 1024 characters (Events resource, id).
        expect(id).toMatch(/^[a-v0-9]{5,1024}$/);
        expect(await sessionEventId(owner, a)).toBe(id);
        if (a !== b) expect(await sessionEventId(owner, b)).not.toBe(id);
      }),
      { numRuns: 80 },
    );
  });
});
