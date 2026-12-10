// What a session looks like in her Google Calendar. calendar-drain writes it and the panel's preview (Ajustes >
// Conexiones > Calendario) shows it, so the preview is the event. Only who and when: no notes, no price.
// Import-free: the panel imports this file too.
// Event fields: https://developers.google.com/workspace/calendar/api/v3/reference/events

export type EventTitle = 'name' | 'initials';

/** Her choices in Ajustes > Conexiones > Calendario (settings.googleCalendar). */
export interface CalendarChoices {
  /** Calendar id; empty means her main calendar. */
  calendar: string;
  eventTitle: EventTitle;
  createOnSave: boolean;
}

/** Before she chooses: initials keep patient names out of her calendar, and saving a session creates its event. */
export const defaultCalendarChoices: CalendarChoices = { calendar: '', eventTitle: 'initials', createOnSave: true };

export interface CalendarEventBody {
  summary: string;
  start: { dateTime: string; timeZone: string } | { date: string };
  end: { dateTime: string; timeZone: string } | { date: string };
  /** Always confirmed: writing it again also brings back an event that was deleted. */
  status: 'confirmed';
  /** Marks the panel's own events, so the Hoy inbox never offers them. */
  extendedProperties: { private: { edenSession: string } };
}

export const initials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => `${word[0]}.`)
    .join(' ');

export const eventTitle = (patientName: string, title: EventTitle): string =>
  `Sesión · ${title === 'initials' ? initials(patientName) : patientName.trim()}`;

/** Wall-clock arithmetic on her calendar's clock; the time zone travels with the event. */
function plusMinutes(date: string, time: string, minutes: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm + minutes)).toISOString().slice(0, 16) + ':00';
}

const nextDay = (date: string): string => plusMinutes(date, '00:00', 24 * 60).slice(0, 10);

export function sessionEvent(
  session: { id: string; date: string; time: string },
  patientName: string,
  title: EventTitle,
  sessionMinutes: number,
  timeZone: string,
): CalendarEventBody {
  const base = { summary: eventTitle(patientName, title), status: 'confirmed' as const, extendedProperties: { private: { edenSession: session.id } } };
  // A session imported without a time (her Notion Fecha held only the day) takes the whole day.
  if (!/^\d{2}:\d{2}$/.test(session.time)) return { ...base, start: { date: session.date }, end: { date: nextDay(session.date) } };
  return {
    ...base,
    start: { dateTime: plusMinutes(session.date, session.time, 0), timeZone },
    end: { dateTime: plusMinutes(session.date, session.time, sessionMinutes), timeZone },
  };
}

/**
 * The event id a session always gets in her calendar. Google lets the client choose it (base32hex: a-v and 0-9, 5 to
 * 1024 characters, unique per calendar), so a retry after a lost response finds the event instead of doubling it.
 */
export async function sessionEventId(owner: string, sessionId: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${owner}/${sessionId}`));
  return 'eden' + [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}
