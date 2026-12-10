import { useState, type ReactNode } from 'react';
import { isCurrent } from '../domain/patientStatus';
import type { Patient, Session } from '../domain/types';
import { dayShort, displayName, todayIso } from '../format';
import { Icon } from '../Icon';
import { clock } from '../pages/sesiones/schedule';
import { actions, newId, useData } from '../store';
import { useToast } from '../ui';
import type { CalendarEvents } from './calendar';
import { linkChange, type InboxItem } from './inbox';
import { problem } from './messages';

// Her calendar's events that are not sessions yet, wherever the panel offers them (Hoy > Por hacer, Sesiones): Registrar,
// Enlazar or "No es sesión", and "Mostrar" for one she hid.

type Calendar = Pick<CalendarEvents, 'hide' | 'unhide'>;

const button = 'inline-flex min-h-11 items-center rounded-control px-3 text-sm sm:min-h-9';
const strong = `${button} border border-field bg-surface font-semibold text-ink hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-50`;
const quiet = `${button} text-ink-2 hover:bg-surface-2 hover:text-ink`;
const control = 'min-h-11 w-full basis-full rounded-control border border-field bg-surface px-2 text-sm text-ink sm:min-h-9 sm:w-auto sm:basis-auto';

export const eventWhen = (item: InboxItem) => `${dayShort(item.event.date)} · ${item.event.time}`;

/** The event's title as the panel shows names (initials in discreet mode). */
export function useEventTitle(item: InboxItem): string {
  const discreet = useData((d) => d.ui.discreet);
  return item.event.title ? displayName({ name: item.event.title }, discreet) : 'Sin título';
}

/**
 * The buttons for one event. Enlazar when a session is its match (or, among several without a time that day, the one she
 * picks); otherwise Registrar for the patient she picks, the one the title names already chosen. `onDone` runs after any.
 */
export function EventActions({ item, calendar, onDone }: { item: InboxItem; calendar: Calendar; onDone?: () => void }) {
  const { event, match, choices } = item;
  const patients = useData((d) => d.patients);
  const sessions = useData((d) => d.sessions);
  const discreet = useData((d) => d.ui.discreet);
  const toast = useToast();
  const [chosen, setChosen] = useState(item.patient?.id ?? '');
  const [picked, setPicked] = useState('');
  const patient: Patient | undefined = patients.find((p) => p.id === chosen);
  const nameOf = (s: Session) => {
    const p = patients.find((x) => x.id === s.patientId);
    return p ? displayName(p, discreet) : 'Paciente';
  };
  const label = eventWhen(item);
  const pickedSession = choices.find((s) => s.id === picked);

  const register = () => {
    if (!patient) return;
    const now = new Date();
    const session: Session = {
      id: newId('s'),
      patientId: patient.id,
      date: event.date,
      time: event.time,
      modality: patient.modality,
      priceCents: patient.priceCents,
      // An event already past took place; she marks a no-show with one tap if it did not.
      status: event.date + event.time < todayIso(now) + clock(now) ? 'done' : 'upcoming',
      payment: null,
      source: 'googleCalendar',
      gcalEventId: event.id,
    };
    actions.saveSession(session);
    toast(`Registrada: ${displayName(patient, discreet)}, ${label}`, () => actions.deleteSession(session.id));
    onDone?.();
  };
  const link = (session: Session) => {
    const { change, undo } = linkChange(sessions.find((s) => s.id === session.id) ?? session, event);
    actions.updateSession(session.id, change);
    toast(`Enlazada: ${nameOf(session)}, ${label}`, () => actions.updateSession(session.id, undo));
    onDone?.();
  };
  const notSession = () => {
    calendar.hide(event.id).then(
      () => toast('Oculto', () => void calendar.unhide(event).catch((error) => toast(problem(error)))),
      (error) => toast(problem(error)),
    );
    onDone?.();
  };
  const show = () =>
    calendar.unhide(event).then(
      () => toast('Se muestra de nuevo', () => void calendar.hide(event.id).catch((error) => toast(problem(error)))),
      (error) => toast(problem(error)),
    );

  return (
    <span className="flex flex-wrap items-center gap-2">
      {event.hidden && (
        <button type="button" onClick={show} className={strong}>
          Mostrar
        </button>
      )}
      {match ? (
        <button type="button" onClick={() => link(match)} aria-label={`Enlazar con la sesión de ${nameOf(match)}, ${label}`} className={strong}>
          Enlazar
        </button>
      ) : choices.length > 0 ? (
        <>
          <select aria-label={`Sesión sin hora para ${label}`} value={picked} onChange={(e) => setPicked(e.target.value)} className={control}>
            <option value="">Sesión sin hora…</option>
            {choices.map((s) => (
              <option key={s.id} value={s.id}>
                {nameOf(s)}
              </option>
            ))}
          </select>
          <button type="button" disabled={!pickedSession} onClick={() => pickedSession && link(pickedSession)} className={strong}>
            Enlazar
          </button>
        </>
      ) : (
        <>
          <select aria-label={`Paciente de ${label}`} value={chosen} onChange={(e) => setChosen(e.target.value)} className={control}>
            <option value="">Paciente…</option>
            {patients
              .filter(isCurrent)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {displayName(p, discreet)}
                </option>
              ))}
          </select>
          <button
            type="button"
            disabled={!patient}
            onClick={register}
            aria-label={patient ? `Registrar sesión de ${displayName(patient, discreet)}, ${label}` : undefined}
            className={strong}
          >
            Registrar
          </button>
        </>
      )}
      {!event.hidden && (
        <button type="button" onClick={notSession} className={quiet}>
          No es sesión
        </button>
      )}
    </span>
  );
}

/** One event as Sesiones lists it beside her sessions: a dashed, muted entry with a calendar icon, and its buttons. */
export function CalendarEntry({ item, calendar, when }: { item: InboxItem; calendar: Calendar; when?: ReactNode }) {
  const title = useEventTitle(item);
  const discreet = useData((d) => d.ui.discreet);
  const known = item.match ? item.patient : null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-control border border-dashed border-field px-3 py-1.5 text-ink-2">
      <span className="flex min-w-0 flex-1 basis-48 items-center gap-2.5">
        <span className="flex-none text-muted">
          <Icon name="calendar" size={16} />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{title}</span>
          <span className="text-[13px] text-muted tabular-nums">
            {when && <>{when} · </>}
            En tu calendario{known && ` · ${displayName(known, discreet)}`}
          </span>
        </span>
      </span>
      <EventActions key={item.event.id} item={item} calendar={calendar} />
    </div>
  );
}

/** Por hacer rows for events in her calendar that are not sessions yet, and "Ver ocultos" for those she hid. */
export function CalendarInbox({ items, hidden, calendar }: { items: InboxItem[]; hidden: InboxItem[]; calendar: Calendar }) {
  const [showHidden, setShowHidden] = useState(false);
  if (items.length === 0 && hidden.length === 0) return null;
  return (
    <div className="flex flex-col">
      {items.length > 0 && <h3 className="px-3 pt-2 pb-1 text-[13px] font-semibold tracking-[.08em] text-muted uppercase">En tu calendario</h3>}
      {items.map((item) => (
        <Row key={item.event.id} item={item} calendar={calendar} />
      ))}
      {hidden.length > 0 && (
        <button
          type="button"
          aria-expanded={showHidden}
          onClick={() => setShowHidden(!showHidden)}
          className="inline-flex min-h-11 items-center gap-1 self-start rounded-control px-3 text-sm text-ink-2 hover:bg-surface-2 hover:text-ink sm:min-h-9"
        >
          {showHidden ? 'Cerrar ocultos' : `Ver ocultos (${hidden.length})`}
          <Icon name={showHidden ? 'up' : 'down'} size={16} />
        </button>
      )}
      {showHidden &&
        hidden.map((item) => (
          <Row key={item.event.id} item={item} calendar={calendar} />
        ))}
    </div>
  );
}

function Row({ item, calendar }: { item: InboxItem; calendar: Calendar }) {
  const discreet = useData((d) => d.ui.discreet);
  const title = useEventTitle(item);
  const known = item.match ? item.patient : null;
  return (
    <div className="flex flex-col gap-2 rounded-control px-3 py-2">
      <span className="flex items-start gap-3">
        <span aria-hidden="true" className={`mt-2 size-2 flex-none rounded-full ${item.event.hidden ? 'bg-field' : 'bg-info-dot'}`} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={`truncate ${item.event.hidden ? 'text-ink-2' : 'text-ink'}`}>{title}</span>
          <span className="text-sm text-ink-2 tabular-nums">
            {eventWhen(item)}
            {known && ` · ${displayName(known, discreet)}`}
            {item.event.hidden && ' · Oculto'}
          </span>
        </span>
      </span>
      <span className="pl-5">
        <EventActions item={item} calendar={calendar} />
      </span>
    </div>
  );
}
