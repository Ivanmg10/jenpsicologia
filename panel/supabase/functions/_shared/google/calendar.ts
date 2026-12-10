// Google Calendar API v3, the calls the connector makes: https://developers.google.com/workspace/calendar/api/v3/reference

import type { CalendarEventBody } from '../calendarEvent.ts';
import type { CalendarInfo } from '../contract.ts';
import { ProviderError, providerError } from '../errors.ts';
import type { Access } from '../types.ts';

export interface GoogleEvent {
  id: string;
  status?: string;
  summary?: string;
  start?: { date?: string; dateTime?: string; timeZone?: string };
  end?: { date?: string; dateTime?: string; timeZone?: string };
  organizer?: { email?: string; self?: boolean };
  extendedProperties?: { private?: Record<string, string> };
}

interface Page<T> {
  items?: T[];
  nextPageToken?: string;
  timeZone?: string;
}

/** Missing or already deleted: https://developers.google.com/workspace/calendar/api/guides/errors (404 notFound, 410 deleted). */
export const isGone = (error: unknown): boolean => error instanceof ProviderError && (error.status === 404 || error.status === 410);
/** 409 duplicate: an event with that id already exists in the calendar. */
export const isDuplicate = (error: unknown): boolean => error instanceof ProviderError && error.status === 409;

export class GoogleCalendar {
  constructor(
    private readonly fetcher: typeof fetch,
    private readonly api: string,
    private readonly access: Access,
  ) {}

  private async call<T>(method: string, path: string, query: Record<string, string> = {}, body?: unknown, renewed = false): Promise<T | null> {
    const url = new URL(this.api + path);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    const response = await this.fetcher(url, {
      method,
      headers: { Authorization: `Bearer ${await this.access.token()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    // 401 authError: the access token expired early or was revoked; a refresh tells which.
    if (response.status === 401 && !renewed) {
      await this.access.renew();
      return this.call(method, path, query, body, true);
    }
    if (!response.ok) throw await providerError('google', response);
    if (response.status === 204) return null;
    return (await response.json()) as T;
  }

  private static events = (calendar: string) => `/calendars/${encodeURIComponent(calendar)}/events`;
  private static event = (calendar: string, id: string) => `${GoogleCalendar.events(calendar)}/${encodeURIComponent(id)}`;

  /** Calendars she owns (calendarList.list, minAccessRole=owner): the only ones calendar.events.owned may write. */
  async calendars(): Promise<CalendarInfo[]> {
    const out: CalendarInfo[] = [];
    let pageToken: string | undefined;
    do {
      const page = await this.call<Page<{ id: string; summary?: string; summaryOverride?: string; primary?: boolean; timeZone?: string }>>(
        'GET',
        '/users/me/calendarList',
        { minAccessRole: 'owner', ...(pageToken ? { pageToken } : {}) },
      );
      for (const c of page?.items ?? []) out.push({ id: c.id, name: c.summaryOverride ?? c.summary ?? c.id, primary: c.primary === true, timeZone: c.timeZone ?? '' });
      pageToken = page?.nextPageToken;
    } while (pageToken);
    return out;
  }

  /** One calendar's entry (calendarList.get): its id ("primary" resolves to her address) and time zone. */
  async calendar(id: string): Promise<{ id: string; timeZone: string }> {
    const entry = await this.call<{ id: string; timeZone: string }>('GET', `/users/me/calendarList/${encodeURIComponent(id)}`);
    if (!entry) throw new ProviderError('google', 204, 'empty');
    return entry;
  }

  async insert(calendar: string, id: string, body: CalendarEventBody): Promise<void> {
    await this.call('POST', GoogleCalendar.events(calendar), {}, { id, ...body });
  }

  /** Writes only the fields given: her own description and reminders on an event she made stay as they are. */
  async patch(calendar: string, id: string, body: CalendarEventBody): Promise<void> {
    await this.call('PATCH', GoogleCalendar.event(calendar, id), {}, body);
  }

  /** Deleting what is already gone is done. */
  async remove(calendar: string, id: string): Promise<void> {
    try {
      await this.call('DELETE', GoogleCalendar.event(calendar, id));
    } catch (error) {
      if (!isGone(error)) throw error;
    }
  }

  /**
   * Marks her own event as a session's, or takes the mark off (null), touching nothing else of it. A private property set
   * to null is deleted: https://developers.google.com/workspace/calendar/api/guides/extended-properties
   */
  async mark(calendar: string, id: string, session: string | null): Promise<void> {
    await this.call('PATCH', GoogleCalendar.event(calendar, id), {}, { extendedProperties: { private: { edenSession: session } } });
  }

  async move(calendar: string, id: string, destination: string): Promise<void> {
    await this.call('POST', `${GoogleCalendar.event(calendar, id)}/move`, { destination });
  }

  /** Single events (recurring ones expanded) overlapping [timeMin, timeMax), and the calendar's time zone. */
  async events(calendar: string, timeMin: string, timeMax: string): Promise<{ timeZone: string; items: GoogleEvent[] }> {
    const items: GoogleEvent[] = [];
    let timeZone = '';
    let pageToken: string | undefined;
    do {
      const page = await this.call<Page<GoogleEvent>>('GET', GoogleCalendar.events(calendar), {
        timeMin,
        timeMax,
        singleEvents: 'true',
        orderBy: 'startTime',
        maxResults: '2500',
        ...(pageToken ? { pageToken } : {}),
      });
      items.push(...(page?.items ?? []));
      timeZone = page?.timeZone ?? timeZone;
      pageToken = page?.nextPageToken;
    } while (pageToken);
    return { timeZone, items };
  }
}
