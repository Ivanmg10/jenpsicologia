// Events in her calendar that no session owns, for "Registrar" and "Enlazar" in Hoy and Sesiones. Read fresh each time
// (events.list over a window) rather than through sync tokens: incremental sync means keeping a copy of her calendar, and
// the connector keeps only the ids of events linked to sessions. https://developers.google.com/workspace/calendar/api/guides/sync

import type { InboxEvent } from '../contract.ts';
import { addDays, localParts } from '../time.ts';
import type { GoogleCalendar } from './calendar.ts';

/** `linked`: events a session owns, left out. `hidden`: events she said are not sessions, listed with `hidden: true`. */
export async function calendarInbox(api: GoogleCalendar, calendar: string, from: string, to: string, linked: Set<string>, hidden: Set<string>): Promise<InboxEvent[]> {
  // A day of margin each side: the window is in her dates, the API's in instants.
  const { timeZone, items } = await api.events(calendar, `${addDays(from, -1)}T00:00:00Z`, `${addDays(to, 2)}T00:00:00Z`);
  const out: InboxEvent[] = [];
  for (const event of items) {
    // All-day entries are not appointments; the panel's own events and those she linked are sessions already;
    // invitations (organizer elsewhere) are not hers to turn into sessions.
    if (!event.start?.dateTime || !event.end?.dateTime || event.status === 'cancelled') continue;
    if (event.extendedProperties?.private?.edenSession || event.organizer?.self !== true || linked.has(event.id)) continue;
    const start = new Date(event.start.dateTime);
    const { date, time } = localParts(start, timeZone || event.start.timeZone || 'UTC');
    if (date < from || date > to) continue;
    const minutes = Math.round((Date.parse(event.end.dateTime) - start.getTime()) / 60_000);
    out.push({ id: event.id, date, time, minutes, title: event.summary ?? '', ...(hidden.has(event.id) && { hidden: true }) });
  }
  return out;
}
