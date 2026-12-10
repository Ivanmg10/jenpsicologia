import type { InboxEvent } from '../../supabase/functions/_shared/contract';
import { isCurrent } from '../domain/patientStatus';
import type { IsoDate, Patient, Session } from '../domain/types';
import { addDays, addMonths, fold } from '../pages/sesiones/schedule';

// Events in her Google Calendar that are not sessions yet, as Hoy > Por hacer and Sesiones offer them.

export interface InboxItem {
  event: InboxEvent;
  /**
   * The session Enlazar makes this event's: one at the same day and time, else one that day without a time (the Notion
   * import brings sessions without one) whose patient the title names, or the only one there is.
   */
  match: Session | null;
  /** Several sessions without a time that day and a title naming none of them: she picks the one Enlazar links. */
  choices: Session[];
  /** The patient the title names, when it names exactly one (the match's patient when there is a match). */
  patient: Patient | null;
}

/** From the 1st of last month (the month still to invoice) to a week ahead (sessions she already put in Google). */
export const inboxWindow = (today: IsoDate): { from: IsoDate; to: IsoDate } => ({ from: `${addMonths(today.slice(0, 7), -1)}-01`, to: addDays(today, 7) });

const words = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** The one patient of `patients` whose first name is in the title and who shares the most words with it; none if tied. */
function namedIn(title: string, patients: Patient[]): Patient | null {
  const said = new Set(words(title));
  const scored = patients
    .map((p) => ({ p, name: words(p.name) }))
    .filter(({ name }) => name.length > 0 && said.has(name[0]))
    .map(({ p, name }) => ({ p, score: name.filter((w) => said.has(w)).length }))
    .sort((a, b) => b.score - a.score);
  if (scored.length === 0 || (scored.length > 1 && scored[0].score === scored[1].score)) return null;
  return scored[0].p;
}

/** The one current patient (Activo or Seguimiento) the title names (see namedIn); none if tied. */
export const guessPatient = (title: string, patients: Patient[]): Patient | null => namedIn(title, patients.filter(isCurrent));

/** A session an event can become the event of: no event yet, and an appointment (a report has none). */
const linkable = (s: Session) => !s.gcalEventId && s.kind !== 'report';

/** Enlazar: the event becomes the session's, and a session without a time takes the event's; `undo` puts back both. */
export const linkChange = (session: Session, event: InboxEvent): { change: Partial<Session>; undo: Partial<Session> } => ({
  change: { gcalEventId: event.id, ...(!session.time && { time: event.time }) },
  undo: { gcalEventId: session.gcalEventId, time: session.time },
});

export function inboxItems(events: InboxEvent[], sessions: Session[], patients: Patient[]): InboxItem[] {
  const owned = new Set(sessions.map((s) => s.gcalEventId).filter(Boolean));
  const byId = new Map(patients.map((p) => [p.id, p]));
  const open = sessions.filter(linkable);
  const free = events.filter((e) => !owned.has(e.id));
  const taken = new Set<string>();
  const claim = (s: Session | undefined) => {
    if (s) taken.add(s.id);
    return s ?? null;
  };
  const untimedOn = (date: IsoDate) => open.filter((s) => s.date === date && !s.time && !taken.has(s.id));

  // First the sure matches, which no guess may take. A title that names a patient points at that patient's session that
  // day (at the event's time, else one without a time), never at someone else's at the same hour; a title that names
  // nobody takes the session at the same day and time.
  // Named events go first, so an unnamed one at the same hour can never take the session a title names, whatever
  // order Google lists them in.
  const sameDay = (event: InboxEvent) => open.filter((s) => !taken.has(s.id) && s.date === event.date);
  const namedOf = free.map((event) => {
    const dayPatients = [...new Set(sameDay(event).map((s) => byId.get(s.patientId)).filter((p): p is Patient => !!p))];
    return guessPatient(event.title, patients) ?? namedIn(event.title, dayPatients);
  });
  const sure: (Session | null)[] = free.map(() => null);
  free.forEach((event, i) => {
    const named = namedOf[i];
    if (!named) return;
    const own = sameDay(event).filter((s) => s.patientId === named.id);
    sure[i] = claim(own.find((s) => s.time === event.time) ?? own.find((s) => !s.time));
  });
  free.forEach((event, i) => {
    if (!namedOf[i]) sure[i] = claim(sameDay(event).find((s) => s.time === event.time));
  });

  // Then a title that names nobody among them: the day's only session without a time is its match when no other such
  // event wants it; otherwise she picks. A title naming another patient is that patient's new session, not a match.
  const guessed = free.map((event, i) => (sure[i] ? null : guessPatient(event.title, patients)));
  return free.map((event, i) => {
    let match = sure[i];
    let choices: Session[] = [];
    // A title that names nobody is never paired with a session without a time by guess: she picks it ("Dentista" at
    // 12:00 must not become Lucía's session).
    if (!match && !guessed[i]) choices = untimedOn(event.date);
    return { event, match, choices, patient: match ? (byId.get(match.patientId) ?? null) : guessed[i] };
  });
}
