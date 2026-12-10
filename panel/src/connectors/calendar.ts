import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { CalendarInfo, InboxEvent } from '../../supabase/functions/_shared/contract';
import type { IsoDate } from '../domain/types';
import { callFunction, restWrite } from './client';
import { useConnectors } from './status';

// The Google Calendar reads the panel makes: her events no session owns, for the window a screen shows (Hoy's inbox,
// Sesiones' month or week), and the calendar list for the picker.

export interface Range {
  from: IsoDate;
  to: IsoDate;
}

const keyOf = (range: Range) => `${range.from}/${range.to}`;

/**
 * The events of each window read so far, kept while the page is open so going back to a month shows it at once; each
 * visit reads it again. "No es sesión" and "Mostrar" change an event in every window that holds it.
 */
export function calendarCache(read: (range: Range) => Promise<InboxEvent[]>) {
  let windows = new Map<string, InboxEvent[]>();
  // Every change she makes counts up: a read sent before one answers with what the server knew then, so it is dropped.
  let changes = 0;
  const inflight = new Map<string, Promise<void>>();
  const listeners = new Set<() => void>();
  const set = (next: Map<string, InboxEvent[]>) => {
    windows = next;
    for (const listener of listeners) listener();
  };
  const mark = (id: string, hidden: boolean) => {
    const next = new Map<string, InboxEvent[]>();
    for (const [key, list] of windows) next.set(key, list.some((e) => e.id === id) ? list.map((e) => (e.id === id ? { ...e, hidden } : e)) : list);
    changes++;
    set(next);
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    snapshot: () => windows,
    get: (range: Range): InboxEvent[] | undefined => windows.get(keyOf(range)),
    /** Reads a window again; one read at a time per window. */
    load(range: Range): Promise<void> {
      const key = keyOf(range);
      let pending = inflight.get(key);
      if (!pending) {
        const asked = changes;
        pending = read(range)
          .then((events) => {
            if (asked === changes) set(new Map(windows).set(key, events));
          })
          .finally(() => inflight.delete(key));
        inflight.set(key, pending);
      }
      return pending;
    },
    hide: (id: string) => mark(id, true),
    show: (id: string) => mark(id, false),
    restore(previous: Map<string, InboxEvent[]>) {
      changes++;
      set(previous);
    },
    clear() {
      if (windows.size) set(new Map());
    },
  };
}

const cache = calendarCache((range) => callFunction<InboxEvent[]>('calendar-inbox', range));

export interface CalendarEvents {
  /** Every event `calendar-inbox` listed, those she hid too (flagged `hidden`). */
  all: InboxEvent[];
  /** Her events in the window no session owns, without those she hid. Empty while Google is not connected. */
  events: InboxEvent[];
  /** Those she hid ("No es sesión"), for "Ver ocultos". */
  hidden: InboxEvent[];
  /** "No es sesión": stops offering it, on every device. */
  hide: (id: string) => Promise<void>;
  /** "Mostrar", or Deshacer after "No es sesión": offers it again. */
  unhide: (event: InboxEvent) => Promise<void>;
}

/** Her calendar's events in `range`, read when the screen opens it and whenever she comes back to the page. */
export function useCalendarEvents(range: Range): CalendarEvents {
  const { google } = useConnectors();
  const usable = !!google && !google.broken;
  const windows = useSyncExternalStore(cache.subscribe, cache.snapshot, cache.snapshot);
  useEffect(() => {
    if (!usable) return cache.clear();
    // A failed read keeps what was shown; the next visit tries again.
    const refresh = () => document.visibilityState === 'visible' && void cache.load(range).catch(() => undefined);
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [usable, range.from, range.to]);

  const list = (usable && windows.get(keyOf(range))) || none;
  const events = useMemo(() => list.filter((e) => !e.hidden), [list]);
  const hidden = useMemo(() => list.filter((e) => e.hidden), [list]);
  const hide = useCallback(async (id: string) => {
    const before = cache.snapshot();
    cache.hide(id);
    try {
      await restWrite('calendar_hidden', 'POST', { event_id: id });
    } catch (error) {
      cache.restore(before);
      throw error;
    }
  }, []);
  const unhide = useCallback(async (event: InboxEvent) => {
    await restWrite(`calendar_hidden?event_id=eq.${encodeURIComponent(event.id)}`, 'DELETE');
    cache.show(event.id);
  }, []);
  return { all: list, events, hidden, hide, unhide };
}

const none: InboxEvent[] = [];

export const listCalendars = (): Promise<CalendarInfo[]> => callFunction<CalendarInfo[]>('google-calendars');
