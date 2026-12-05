// One queued session → its event in her chosen calendar. Called by calendar-drain for every claimed row.

import { type CalendarChoices, sessionEvent, sessionEventId } from '../calendarEvent.ts';
import type { Db, Job, Link } from '../types.ts';
import { digest } from '../digest.ts';
import { type GoogleCalendar, isDuplicate, isGone } from './calendar.ts';

export interface CalendarContext {
  owner: string;
  db: Db;
  api: GoogleCalendar;
  choices: CalendarChoices;
  sessionMinutes: number;
  /** The calendar's time zone (cached per run). */
  timeZone(calendar: string): Promise<string>;
  /** Now on that clock: 'YYYY-MM-DD' and 'HH:MM'. */
  now(timeZone: string): { date: string; time: string };
}

interface SessionData {
  id: string;
  patientId: string;
  /** 'report' for an informe (Session.kind in the panel): no appointment, so never an event. */
  kind?: string;
  date: string;
  time: string;
  /** Her own event, linked from the Hoy inbox (Registrar or Enlazar). */
  gcalEventId?: string;
  /** 'notion' for a session the Notion import brought in. */
  source?: string;
}

interface PatientData {
  name: string;
  archived?: boolean;
}

const calendarOf = (link: Link, fallback: string): string => (typeof link.meta.calendar === 'string' ? link.meta.calendar : fallback);

/** Still to come on that clock: a later day, or later today (a session without a time takes its whole day). */
const ahead = (session: SessionData, now: { date: string; time: string }): boolean =>
  session.date > now.date || (session.date === now.date && (!session.time || session.time > now.time));

/** Creates the event, or writes over the one a lost response already created (same id), bringing it back if deleted. */
async function insertOrRevive(api: GoogleCalendar, calendar: string, id: string, body: Parameters<GoogleCalendar['patch']>[2]): Promise<void> {
  try {
    await api.insert(calendar, id, body);
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    await api.patch(calendar, id, body);
  }
}

export async function syncSessionEvent(job: Job, ctx: CalendarContext): Promise<void> {
  const { db, api, owner } = ctx;
  const record = (await db.record(owner, 'session', job.entity_id)) as SessionData | null;
  // An informe is no appointment: it never gets an event, and one it somehow has goes as a deleted session's does (the
  // panel's own leaves her calendar; one of hers only loses the panel's mark).
  const session = record?.kind === 'report' ? null : record;
  const patient = session ? ((await db.record(owner, 'patient', session.patientId)) as PatientData | null) : null;
  let link = await db.link(owner, 'google', 'session', job.entity_id);
  const target = ctx.choices.calendar || 'primary';
  const timeZone = await ctx.timeZone(target);

  // An event she made herself (adopted through Registrar or Enlazar) stays hers: the panel only marks it as the
  // session's, and never renames, moves or deletes it. Once the session is gone or names it no longer (Deshacer), she
  // keeps it without the mark, and the inbox offers it again.
  if (link?.meta.created === false && (!session || !patient || session.gcalEventId !== link.external_id)) {
    try {
      await api.mark(calendarOf(link, target), link.external_id, null);
    } catch (error) {
      if (!isGone(error)) throw error;
    }
    await db.deleteLink(owner, 'google', 'session', job.entity_id);
    link = null;
  }

  // Deleted: the panel's event leaves her calendar.
  if (!session || !patient) {
    if (link) {
      await api.remove(calendarOf(link, target), link.external_id);
      await db.deleteLink(owner, 'google', 'session', job.entity_id);
    }
    return;
  }
  if (link?.meta.created === false) return;

  // A patient she archived: the events of her sessions still to come leave her calendar and stay out while she is
  // archived, and no session of hers gets a new one; a past event stays as it is. The link stays, marked removed, so
  // restoring the patient brings back that same event (the panel's or her own), whatever createOnSave says.
  if (patient.archived === true && (!link || link.meta.removed === true || ahead(session, ctx.now(timeZone)))) {
    if (link && link.meta.removed !== true) {
      await api.remove(calendarOf(link, target), link.external_id);
      await db.saveLink(owner, 'google', { ...link, meta: { ...link.meta, removed: true } });
    }
    return;
  }

  const body = sessionEvent(session, patient.name, ctx.choices.eventTitle, ctx.sessionMinutes, timeZone);
  const hash = await digest(JSON.stringify(body));
  // From here every event is the panel's own.
  const save = (externalId: string) =>
    db.saveLink(owner, 'google', { entity: 'session', entity_id: session.id, external_id: externalId, meta: { calendar: target, hash, created: true } });
  const ownId = () => sessionEventId(owner, session.id);

  // She linked an event she made by hand: marked, it becomes the session's event as she wrote it, and a copy the panel
  // made goes.
  if (session.gcalEventId && session.gcalEventId !== link?.external_id) {
    if (link) await api.remove(calendarOf(link, target), link.external_id);
    try {
      await api.mark(target, session.gcalEventId, session.id);
      await db.saveLink(owner, 'google', { entity: 'session', entity_id: session.id, external_id: session.gcalEventId, meta: { calendar: target, created: false } });
    } catch (error) {
      if (!isGone(error)) throw error;
      // Her event is gone: the session keeps an event of its own.
      const id = await ownId();
      await insertOrRevive(api, target, id, body);
      await save(id);
    }
    return;
  }

  // Restored: writing the removed event revives it (Google keeps a deleted event's id), then it follows her calendar.
  if (link?.meta.removed === true) {
    const calendar = calendarOf(link, target);
    try {
      await api.patch(calendar, link.external_id, body);
      if (calendar !== target) await api.move(calendar, link.external_id, target);
      await save(link.external_id);
    } catch (error) {
      if (!isGone(error)) throw error;
      const id = await ownId();
      await insertOrRevive(api, target, id, body);
      await save(id);
    }
    return;
  }

  if (link) {
    let calendar = calendarOf(link, target);
    if (calendar === target && link.meta.hash === hash) return;
    try {
      if (calendar !== target) {
        await api.move(calendar, link.external_id, target);
        calendar = target;
      }
      await api.patch(target, link.external_id, body);
      await save(link.external_id);
    } catch (error) {
      if (!isGone(error)) throw error;
      const id = await ownId();
      await insertOrRevive(api, target, id, body);
      await save(id);
    }
    return;
  }

  // A session imported from Notion already has its appointment in her calendar, made by her: the panel never adds a
  // copy of its own (Enlazar links the two if she wants).
  if (!ctx.choices.createOnSave || session.source === 'notion') return;
  const id = await ownId();
  await insertOrRevive(api, target, id, body);
  await save(id);
}
