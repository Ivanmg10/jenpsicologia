import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useCalendarEvents, type CalendarEvents, type Range } from '../../connectors/calendar';
import { CalendarEntry, EventActions, eventWhen, useEventTitle } from '../../connectors/CalendarInbox';
import { inboxItems, type InboxItem } from '../../connectors/inbox';
import { isReport } from '../../domain/sessions';
import type { IsoDate, Month, Session } from '../../domain/types';
import { dateShort, dayShort, euros, monthLong, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { useData } from '../../store';
import { Chip, useToast } from '../../ui';
import { blockTone, Choices, KindChip, nameOf, OriginChip, Sheet, SheetHeader, StateChip, TimeText, useNow, usePatientMap, usePaymentMethods } from './parts';
import { addDays, addMonths, byDateTime, clashes, countText, dropTime, EVERY_MONTH, FIRST_YEAR, gridTimes, isUnmarked, isOpen, isShownDay, isShownMonth, kindCounts, LAST_YEAR, listTotals, mondayOf, monthRange, rowOf, sessionState, weekDays, type SessionState } from './schedule';
import { SessionEditor, useChangeSession } from './SessionEditor';

type View = 'tabla' | 'semana';
type Filter = 'todas' | 'sincobrar' | 'sinmarcar' | 'noacude';
/** The filters that also list every month at once (EVERY_MONTH), as Hoy counts them. */
const everyMonthFilters: Filter[] = ['sincobrar', 'sinmarcar'];

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const passes = (filter: Filter, s: Session, today: IsoDate) =>
  filter === 'sincobrar' ? sessionState(s) === 'unpaid' : filter === 'sinmarcar' ? isUnmarked(s, today) : filter === 'noacude' ? s.status === 'noShow' : true;

type Calendar = Pick<CalendarEvents, 'hide' | 'unhide'>;

/**
 * Her calendar's events in the window no session owns, to list beside the sessions as "En tu calendario" (none of those
 * she hid, and none at all while Google is not connected). Nothing becomes a session until she says so.
 */
function useCalendarEntries(range: Range): { entries: InboxItem[]; calendar: Calendar } {
  const calendar = useCalendarEvents(range);
  const sessions = useData((d) => d.sessions);
  const patients = useData((d) => d.patients);
  const entries = useMemo(() => inboxItems(calendar.events, sessions, patients), [calendar.events, sessions, patients]);
  return { entries, calendar };
}

/** "2 sesiones · 1 en tu calendario", or only the part a day has. */
const dayCount = (list: Session[], entries: number) =>
  [list.length || !entries ? countText(kindCounts(list)) : '', entries ? `${entries} en tu calendario` : ''].filter(Boolean).join(' · ');

/** A session or a calendar entry, in one list by date and time. */
type Line = { session: Session; item?: undefined } | { item: InboxItem; session?: undefined };
const lineAt = (l: Line) => (l.session ? l.session.date + l.session.time : l.item.event.date + l.item.event.time);
const lines = (sessions: Session[], entries: InboxItem[]): Line[] =>
  [...sessions.map((session) => ({ session })), ...entries.map((item) => ({ item }))].sort((a, b) => lineAt(a).localeCompare(lineAt(b)));

/** One screen for the month (table, or a list by day on a phone) and the week, kept in the URL so links can open it. */
export function Sesiones() {
  const today = todayIso(useNow());
  const [params, setParams] = useSearchParams();
  const view: View = params.get('vista') === 'semana' ? 'semana' : 'tabla';
  // Anything else in the URL (typed by hand, or past the last year) opens today's month or week, never a crash.
  const asked = params.get('mes');
  const month: Month = isShownMonth(asked) ? asked : today.slice(0, 7);
  const filter = (['sincobrar', 'sinmarcar', 'noacude'].includes(params.get('filtro') ?? '') ? params.get('filtro') : 'todas') as Filter;
  // Sin cobrar and Sin marcar also list every month at once, as Hoy counts them.
  const everyMonth = asked === EVERY_MONTH && everyMonthFilters.includes(filter);
  const week = params.get('semana');
  const monday = mondayOf(isShownDay(week) ? week : today);
  const day = params.get('dia');
  const [editing, setEditing] = useState<string | null>(null);

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) next.set(k, v);
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageTitle
        title={
          <span className="flex flex-wrap items-center gap-4">
            Sesiones
            <span className="font-sans text-base">
              <Choices
                label="Vista"
                value={view}
                onChange={(vista) => set({ vista })}
                options={[
                  { value: 'tabla', label: <><span className="sm:hidden">Lista</span><span className="hidden sm:inline">Tabla</span></> },
                  { value: 'semana', label: 'Semana' },
                ]}
              />
            </span>
          </span>
        }
      />
      {view === 'tabla' ? (
        <MonthView month={month} everyMonth={everyMonth} filter={filter} today={today} onMonth={(mes) => set({ mes })} onFilter={(filtro) => set({ filtro })} onOpen={setEditing} />
      ) : (
        <WeekView monday={monday} today={today} day={isShownDay(day) ? day : null} onWeek={(semana) => set({ semana, dia: semana })} onDate={(dia) => set({ semana: mondayOf(dia), dia })} onDay={(dia) => set({ dia })} onOpen={setEditing} />
      )}
      {editing && <SessionEditor sessionId={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

const todayButton = 'min-h-11 rounded-control px-3 text-sm font-semibold text-ink-2 hover:bg-surface-2 sm:min-h-9';

/**
 * Jumps to the month or the day she picks, as the arrows would (a month field, or a day whose week opens). Left
 * uncontrolled, so a browser that shows a plain text box still lets her type a whole value; it follows the page (the
 * arrows, Hoy) while she is not in it, and keeps the keyboard focus across jumps.
 */
function JumpTo({ kind, value, onJump }: { kind: 'month' | 'date'; value: string; onJump: (value: string) => void }) {
  const valid = kind === 'month' ? isShownMonth : isShownDay;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = value;
  }, [value]);
  return (
    <input
      ref={input}
      type={kind}
      aria-label={kind === 'month' ? 'Ir al mes' : 'Ir a la semana del día'}
      min={kind === 'month' ? `${FIRST_YEAR}-01` : `${FIRST_YEAR}-01-01`}
      max={kind === 'month' ? `${LAST_YEAR}-12` : `${LAST_YEAR}-12-31`}
      defaultValue={value}
      onChange={(e) => valid(e.target.value) && e.target.value !== value && onJump(e.target.value)}
      className="min-h-11 w-auto min-w-0 rounded-control border border-field bg-surface px-2 text-sm text-ink tabular-nums sm:min-h-9"
    />
  );
}

function Stepper({ label, prev, next, children }: { label: [string, string]; prev: () => void; next: () => void; children: ReactNode }) {
  const arrow = 'grid size-11 place-items-center rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink sm:size-9';
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-label={label[0]} onClick={prev} className={arrow}>
        <Icon name="back" />
      </button>
      {children}
      <button type="button" aria-label={label[1]} onClick={next} className={arrow}>
        <Icon name="chevron" />
      </button>
    </div>
  );
}

/** A month's sessions, or with `everyMonth` those of every month (under Sin cobrar or Sin marcar), each then dated in full. */
function MonthView({ month, everyMonth, filter, today, onMonth, onFilter, onOpen }: { month: Month; everyMonth: boolean; filter: Filter; today: IsoDate; onMonth: (m: Month) => void; onFilter: (f: Filter) => void; onOpen: (id: string) => void }) {
  const sessions = useData((d) => d.sessions);
  const discreet = useData((d) => d.ui.discreet);
  const methods = usePaymentMethods();
  const patients = usePatientMap();
  const [showEarlier, setShowEarlier] = useState(false);
  const { entries: ofCalendar, calendar } = useCalendarEntries(monthRange(month));

  const ofMonth = useMemo(() => (everyMonth ? [...sessions] : sessions.filter((s) => s.date.startsWith(month))).sort(byDateTime), [sessions, month, everyMonth]);
  const dayText = everyMonth ? dateShort : dayShort;
  const listed = ofMonth.filter((s) => passes(filter, s, today));
  // Her calendar's events show with every session, not under a filter of sessions.
  const entries = filter === 'todas' ? ofCalendar : [];
  // The table reads newest first, still-to-come sessions ("Próxima") included, so its total is the month's.
  const tableLines = lines(listed, entries).reverse();
  const totals = listTotals(listed);
  const count = (f: Filter) => ofMonth.filter((s) => passes(f, s, today)).length;

  // The phone list starts today in the current month; earlier days unfold on request.
  const dates = [...listed.map((s) => s.date), ...entries.map((i) => i.event.date)];
  const hideEarlier = filter === 'todas' && month === today.slice(0, 7) && !showEarlier && dates.some((d) => d < today);
  const days = [...new Set(dates.filter((d) => !hideEarlier || d >= today))].sort();
  const totalText = (t: typeof totals, n: number) => (filter === 'noacude' ? plural(n, 'no acude', 'no acude') : countText(t));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Stepper label={['Mes anterior', 'Mes siguiente']} prev={() => onMonth(addMonths(month, -1))} next={() => onMonth(addMonths(month, 1))}>
            <h2 className="min-w-44 text-center font-serif text-[22px] font-medium">{everyMonth ? 'Todos los meses' : capital(monthLong(month))}</h2>
          </Stepper>
          <span className="flex items-center gap-1">
            <button type="button" onClick={() => onMonth(today.slice(0, 7))} className={todayButton}>
              Hoy
            </button>
            <JumpTo kind="month" value={month} onJump={onMonth} />
          </span>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          <Choices
            label="Filtro"
            value={filter}
            onChange={onFilter}
            options={[
              { value: 'todas', label: 'Todas' },
              { value: 'sincobrar', label: `Sin cobrar · ${count('sincobrar')}` },
              { value: 'sinmarcar', label: `Sin marcar · ${count('sinmarcar')}` },
              { value: 'noacude', label: `No acude · ${count('noacude')}` },
            ]}
          />
          {everyMonthFilters.includes(filter) && !everyMonth && (
            <button type="button" onClick={() => onMonth(EVERY_MONTH)} className={todayButton}>
              Todos los meses
            </button>
          )}
        </span>
      </div>

      <section aria-label="Sesiones del mes" className="hidden overflow-hidden rounded-card border border-line bg-surface shadow-card sm:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left">
            <thead className="text-xs font-semibold tracking-wider text-muted uppercase">
              <tr className="border-b border-line">
                {['Fecha', 'Hora', 'Paciente', 'Modalidad', 'Precio', 'Estado', 'Cobro'].map((h) => (
                  <th key={h} scope="col" className={`px-3 py-3 font-semibold first:pl-6 last:pr-6 ${h === 'Precio' ? 'text-right' : ''}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableLines.map(({ session: s, item }) => {
                if (!s)
                  return (
                    <tr key={`ev-${item.event.id}`} className="border-b border-line-soft">
                      <td className="py-2.5 pr-3 pl-6 whitespace-nowrap text-ink-2">{dayShort(item.event.date)}</td>
                      <td className="px-3 text-ink-2 tabular-nums">{item.event.time}</td>
                      <td colSpan={5} className="py-1.5 pr-6 pl-3">
                        <CalendarEntry item={item} calendar={calendar} />
                      </td>
                    </tr>
                  );
                const state = sessionState(s);
                return (
                  <tr key={s.id} onClick={() => onOpen(s.id)} className="cursor-pointer border-b border-line-soft hover:bg-surface-2">
                    <td className="py-2.5 pr-3 pl-6 whitespace-nowrap">{dayText(s.date)}</td>
                    <td className="px-3 text-ink-2 tabular-nums"><TimeText session={s} /></td>
                    <td className="px-3">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(s.id); }} className="min-h-9 text-left font-semibold text-ink hover:underline">
                          {nameOf(patients, s.patientId, discreet)}
                        </button>
                        <OriginChip session={s} />
                        {s.note && <span className="text-[13px] text-muted">{s.note}</span>}
                      </span>
                    </td>
                    <td className="px-3">
                      <KindChip session={s} />
                    </td>
                    <td className={`px-3 text-right whitespace-nowrap tabular-nums ${state === 'noShow' ? 'text-muted line-through' : ''}`}>{euros(s.priceCents)}</td>
                    <td className="px-3">
                      {s.status === 'done' ? (
                        <span className="inline-flex items-center gap-1.5 text-sm text-ink-2">
                          <Icon name="check" size={14} />
                          Hecha
                        </span>
                      ) : s.status === 'noShow' ? (
                        <Chip tone="miss">No acude</Chip>
                      ) : (
                        <span className="rounded-full border border-field px-2.5 py-0.5 text-[13px] font-semibold text-ink-2">{s.date < today ? 'Sin marcar' : 'Próxima'}</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-6 pl-3 text-sm">
                      {state === 'paid' ? (
                        methods.label(s.payment!)
                      ) : state === 'unpaid' ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-warn-fg">
                          <span aria-hidden="true" className="size-2 rounded-full bg-warn-dot" />
                          Pendiente
                        </span>
                      ) : (
                        <span className="text-muted">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {tableLines.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-ink-2">
                    Sin sesiones
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="bg-surface-2 font-semibold">
                <th scope="row" className="py-3 pr-3 pl-6">
                  Total
                </th>
                <td />
                <td className="px-3">{totalText(totals, listed.length)}</td>
                <td />
                <td className="px-3 text-right tabular-nums">{euros(totals.cents)}</td>
                <td colSpan={2} className="py-3 pr-6 pl-3 text-sm font-normal text-ink-2 tabular-nums">
                  Cobrado {euros(totals.paidCents)} · Pendiente {euros(totals.pendingCents)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <div className="flex flex-col gap-5 sm:hidden">
        <p className="rounded-card border border-line bg-surface px-4 py-3 text-sm text-ink-2 tabular-nums">
          <strong className="text-ink">{totalText(totals, listed.length)}</strong> · {euros(totals.cents)} · Pendiente <span className="font-semibold text-warn-fg">{euros(totals.pendingCents)}</span>
        </p>
        {days.map((day, i) => {
          const ofDay = listed.filter((s) => s.date === day);
          const entriesOfDay = entries.filter((i) => i.event.date === day);
          const title = day === today ? `Hoy · ${dayText(day)}` : day === addDays(today, 1) ? `Mañana · ${dayText(day)}` : dayText(day);
          return (
            <section key={day} aria-label={title} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-serif text-lg font-medium">{title}</h3>
                <span className="flex items-center gap-2 text-sm text-ink-2">
                  {dayCount(ofDay, entriesOfDay.length)}
                  {i === 0 && (hideEarlier || showEarlier) && filter === 'todas' && (
                    <button type="button" aria-expanded={showEarlier} onClick={() => setShowEarlier(!showEarlier)} className="min-h-11 rounded-control px-2 font-semibold text-accent-ink hover:bg-surface-2">
                      {showEarlier ? 'Ocultar anteriores' : 'Anteriores'}
                    </button>
                  )}
                </span>
              </div>
              <DayList sessions={ofDay} entries={entriesOfDay} calendar={calendar} onOpen={onOpen} />
            </section>
          );
        })}
        {days.length === 0 && <p className="py-6 text-center text-ink-2">Nada por aquí</p>}
      </div>
    </>
  );
}

function DayList({ sessions, entries, calendar, onOpen }: { sessions: Session[]; entries: InboxItem[]; calendar: Calendar; onOpen: (id: string) => void }) {
  const patients = usePatientMap();
  const discreet = useData((d) => d.ui.discreet);
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      {lines(sessions, entries).map(({ session: s, item }) =>
        !s ? (
          <div key={`ev-${item.event.id}`} className="border-b border-line-soft p-2 last:border-b-0">
            <CalendarEntry item={item} calendar={calendar} when={item.event.time} />
          </div>
        ) : (
        <button key={s.id} type="button" aria-haspopup="dialog" onClick={() => onOpen(s.id)} className="flex min-h-16 w-full items-center gap-3 border-b border-line-soft px-4 py-2.5 text-left last:border-b-0 hover:bg-surface-2">
          <span className="w-12 flex-none font-semibold tabular-nums"><TimeText session={s} /></span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="truncate font-semibold">{nameOf(patients, s.patientId, discreet)}</span>
            <span className="flex flex-wrap items-center gap-1.5 text-[13px] text-ink-2">
              <KindChip session={s} />
              <span className="tabular-nums">{euros(s.priceCents)}</span>
              {s.status !== 'upcoming' && <StateChip session={s} />}
            </span>
          </span>
          <span className="text-muted">
            <Icon name="chevron" />
          </span>
        </button>
        ),
      )}
    </div>
  );
}

const stateLabel: Record<SessionState, string> = { paid: 'Cobrada', unpaid: 'Por cobrar', upcoming: 'Próxima', noShow: 'No acude' };
const legend = (Object.keys(stateLabel) as SessionState[]).map((state) => ({ tone: blockTone[state], label: stateLabel[state] }));

function weekTitle(monday: IsoDate): string {
  const sunday = addDays(monday, 6);
  const day = (d: IsoDate, withMonth: boolean) =>
    new Date(`${d}T12:00:00`).toLocaleDateString('es-ES', withMonth ? { day: 'numeric', month: 'long' } : { day: 'numeric' });
  return monday.slice(5, 7) === sunday.slice(5, 7) ? `${day(monday, false)} a ${day(sunday, true)}` : `${day(monday, true)} a ${day(sunday, true)}`;
}

function WeekView({ monday, today, day, onWeek, onDate, onDay, onOpen }: { monday: IsoDate; today: IsoDate; day: string | null; onWeek: (m: IsoDate) => void; onDate: (d: IsoDate) => void; onDay: (d: IsoDate) => void; onOpen: (id: string) => void }) {
  const sessions = useData((d) => d.sessions);
  const hours = useData((d) => d.settings.hours);
  const discreet = useData((d) => d.ui.discreet);
  const methods = usePaymentMethods();
  const patients = usePatientMap();
  const days = weekDays(monday);
  const ofWeek = useMemo(() => sessions.filter((s) => !isReport(s) && s.date >= days[0] && s.date <= days[6]).sort(byDateTime), [sessions, days[0]]);
  const { entries, calendar } = useCalendarEntries({ from: days[0], to: days[6] });
  const [opened, setOpened] = useState<string | null>(null);
  const openedItem = entries.find((i) => i.event.id === opened);
  // Desktop: a session dragged onto another day or hour moves there (Deshacer puts it back); a clash refuses the move.
  const change = useChangeSession();
  const toast = useToast();
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const invoices = useData((d) => d.invoices);
  const moveTo = (id: string, d: IsoDate, rowTime: string) => {
    const s = sessions.find((x) => x.id === id);
    if (!s) return;
    // A session an issued invoice bills stays put here: its sheet says which invoice, and Rectificar corrects it.
    const billedIn = invoices.find((i) => i.lines.some((l) => l.sessionId === s.id));
    if (billedIn) return toast(`Ya está en la factura ${billedIn.number}: ábrela para cambiarla`);
    const time = dropTime(s, rowTime);
    if (s.date === d && s.time === time) return;
    const clash = clashes(sessions, d, time, hours.sessionMinutes, s.id);
    if (clash.length) return toast(`A esa hora ya está ${nameOf(patients, clash[0].patientId, discreet)}`);
    change(s, { date: d, time }, `${nameOf(patients, s.patientId, discreet)}: movida al ${dayShort(d)}, ${time}`);
  };
  const dropTarget = (d: IsoDate, t: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!dragging) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setOver(`${d} ${t}`);
    },
    onDragLeave: () => setOver((o) => (o === `${d} ${t}` ? null : o)),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain') || dragging;
      setOver(null);
      setDragging(null);
      if (id) moveTo(id, d, t);
    },
  });
  const timed = ofWeek.filter((s) => s.time);
  const untimed = ofWeek.filter((s) => !s.time);
  // Sessions without a time (imported from Notion) sit in a row of their own under the days, as tall as the busiest day.
  const untimedRows = Math.max(0, ...days.map((d) => untimed.filter((s) => s.date === d).length));
  // Her calendar's events are all timed (calendar-inbox lists no all-day ones): each sits in its hour's row.
  const times = gridTimes(hours, [...timed, ...entries.map((i) => i.event)]);
  const selected = day && days.includes(day) ? day : days.includes(today) ? today : days[0];
  const ofSelected = ofWeek.filter((s) => s.date === selected);
  const entriesOfSelected = entries.filter((i) => i.event.date === selected);
  const inRow = (d: IsoDate, row: number) => ({
    sessions: timed.filter((s) => s.date === d && rowOf(times, s.time) === row),
    entries: entries.filter((i) => i.event.date === d && rowOf(times, i.event.time) === row),
  });
  // Each hour row is as tall as its busiest day, as the "Sin hora" row is, so two blocks in one hour never clip and the
  // rows stay level across the days.
  const rowHeights = times.map((_, row) => ({ height: `${Math.max(1, ...days.map((d) => { const r = inRow(d, row); return r.sessions.length + r.entries.length; })) * 4}rem` }));
  const weekdayName = (d: IsoDate) => new Date(`${d}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
  const block = (s: Session) => (
    <button
      key={s.id}
      type="button"
      draggable
      title="Arrastra para cambiar día u hora"
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', s.id);
        e.dataTransfer.effectAllowed = 'move';
        setDragging(s.id);
      }}
      onDragEnd={() => {
        setDragging(null);
        setOver(null);
      }}
      onClick={() => onOpen(s.id)}
      className={`flex h-[3.6rem] flex-none cursor-grab flex-col justify-center gap-0.5 overflow-hidden rounded-lg border px-2 py-1 text-left hover:brightness-95 ${blockTone[sessionState(s)]} ${dragging === s.id ? 'opacity-50' : ''}`}
    >
      <span className="truncate text-[13px] font-semibold">{nameOf(patients, s.patientId, discreet)}</span>
      <span className="truncate text-xs text-ink-2">
        {(s.time ? `${s.time} · ` : '') + (s.payment ? methods.label(s.payment) : s.status === 'upcoming' && s.date < today ? 'Sin marcar' : stateLabel[sessionState(s)])}
      </span>
    </button>
  );
  const untimedHeight = { height: `${untimedRows * 4}rem` };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Stepper label={['Semana anterior', 'Semana siguiente']} prev={() => onWeek(addDays(monday, -7))} next={() => onWeek(addDays(monday, 7))}>
            <button type="button" onClick={() => onWeek(mondayOf(today))} className={todayButton}>
              Hoy
            </button>
          </Stepper>
          <JumpTo kind="date" value={day ?? monday} onJump={onDate} />
          <h2 className="font-serif text-[22px] font-medium">{weekTitle(monday)}</h2>
        </div>
        <div aria-label="Leyenda" className="hidden flex-wrap gap-3 text-[13px] text-ink-2 sm:flex">
          {legend.map((l) => (
            <span key={l.label} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={`size-3 rounded border ${l.tone}`} />
              {l.label}
            </span>
          ))}
          {entries.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-3 rounded border border-dashed border-field" />
              En tu calendario
            </span>
          )}
        </div>
      </div>

      <section aria-label="Calendario de la semana" className="hidden overflow-x-auto rounded-card border border-line bg-surface shadow-card sm:block">
        <div className="flex min-w-[940px]">
          <div aria-hidden="true" className="flex w-14 flex-none flex-col">
            <span className="h-16 border-b border-line" />
            {untimedRows > 0 && (
              <span style={untimedHeight} className="border-b border-line pt-1.5 pr-2 text-right text-xs font-semibold text-muted">
                Sin hora
              </span>
            )}
            {times.map((t, row) => (
              <span key={t} style={rowHeights[row]} className="flex-none border-b border-line-soft pt-1.5 pr-2 text-right text-xs font-semibold text-muted tabular-nums">
                {t}
              </span>
            ))}
          </div>
          {days.map((d) => {
            const isToday = d === today;
            return (
              <div key={d} className="flex min-w-0 flex-1 flex-col border-l border-line-soft">
                <div className={`flex h-16 flex-col items-center justify-center gap-0.5 border-b border-line ${isToday ? 'bg-invert-bg text-invert-fg' : ''}`}>
                  <span className="text-xs font-semibold tracking-[.08em] uppercase">{weekdayName(d)}</span>
                  <span className="font-serif text-[22px] leading-none font-medium">{Number(d.slice(8))}</span>
                </div>
                {untimedRows > 0 && (
                  <div style={untimedHeight} className="flex flex-col gap-0.5 border-b border-line p-[3px]">
                    {untimed.filter((s) => s.date === d).map(block)}
                  </div>
                )}
                {times.map((t, row) => {
                  const { sessions: here, entries: hereEntries } = inRow(d, row);
                  const busy = here.length + hereEntries.length > 0;
                  const open = isOpen(hours, d, t);
                  return (
                    <div
                      key={t}
                      style={rowHeights[row]}
                      {...dropTarget(d, t)}
                      className={`flex flex-none flex-col gap-0.5 border-b border-line-soft p-[3px] ${open || busy ? '' : 'bg-surface-2'} ${over === `${d} ${t}` ? 'outline-2 -outline-offset-2 outline-accent-ink outline-dashed' : ''}`}
                    >
                      {here.map(block)}
                      {hereEntries.map((item) => (
                        <EntryBlock key={item.event.id} item={item} onOpen={() => setOpened(item.event.id)} />
                      ))}
                      {!busy && open && (
                        <Link
                          to={`/sesiones/nueva?fecha=${d}&hora=${t}`}
                          aria-label={`Nueva sesión, ${dayShort(d)}, ${t}`}
                          className="group grid h-full place-items-center rounded-lg text-muted hover:bg-surface-2 focus-visible:bg-surface-2"
                        >
                          <span className="opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                            <Icon name="plus" />
                          </span>
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </section>

      <div className="flex flex-col gap-4 sm:hidden">
        <div role="group" aria-label="Días" className="grid grid-cols-7 gap-1.5">
          {days.map((d) => {
            const n = ofWeek.filter((s) => s.date === d).length;
            const on = d === selected;
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={`${dayShort(d)}, ${plural(n, 'sesión', 'sesiones')}`}
                onClick={() => onDay(d)}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl text-xs ${
                  on ? 'border border-invert-bg bg-invert-bg text-invert-fg' : d === today ? 'border-2 border-accent-ink bg-surface' : 'border border-line bg-surface'
                }`}
              >
                <span className="font-semibold uppercase">{weekdayName(d)}</span>
                <span className="font-serif text-lg leading-none">{Number(d.slice(8))}</span>
                <span className={`h-4 font-bold ${on ? '' : 'text-accent-ink'}`}>{n || ''}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-baseline justify-between">
          <h3 className="font-serif text-lg font-medium">
            {capital(new Date(`${selected}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' }))}
            {selected === today && ' · Hoy'}
          </h3>
          <span className="text-sm text-ink-2">
            {dayCount(ofSelected, entriesOfSelected.length)}
          </span>
        </div>
        {ofSelected.length + entriesOfSelected.length > 0 ? (
          <DayList sessions={ofSelected} entries={entriesOfSelected} calendar={calendar} onOpen={onOpen} />
        ) : (
          <p className="py-4 text-center text-ink-2">Sin sesiones</p>
        )}
      </div>
      {openedItem && <EntrySheet item={openedItem} calendar={calendar} onClose={() => setOpened(null)} />}
    </>
  );
}

/** A calendar entry in the week grid: dashed and muted beside the sessions; it opens its buttons in a sheet. */
function EntryBlock({ item, onOpen }: { item: InboxItem; onOpen: () => void }) {
  const title = useEventTitle(item);
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={`En tu calendario: ${title}, ${eventWhen(item)}`}
      onClick={onOpen}
      className="flex h-[3.6rem] flex-none flex-col justify-center gap-0.5 overflow-hidden rounded-lg border border-dashed border-field bg-surface px-2 py-1 text-left text-ink-2 hover:bg-surface-2"
    >
      <span className="flex min-w-0 items-center gap-1 text-[13px] font-semibold">
        <span className="flex-none text-muted">
          <Icon name="calendar" size={13} />
        </span>
        <span className="truncate">{title}</span>
      </span>
      <span className="truncate text-xs text-muted">{item.event.time} · En tu calendario</span>
    </button>
  );
}

function EntrySheet({ item, calendar, onClose }: { item: InboxItem; calendar: Calendar; onClose: () => void }) {
  const title = useEventTitle(item);
  const discreet = useData((d) => d.ui.discreet);
  const patients = usePatientMap();
  return (
    <Sheet labelledBy="evento-calendario" onClose={onClose}>
      <SheetHeader id="evento-calendario" title={title} subtitle={`${eventWhen(item)} · ${item.event.minutes} min · En tu calendario`} onClose={onClose} />
      {item.match && <p className="text-sm text-ink-2">Coincide con la sesión de {nameOf(patients, item.match.patientId, discreet)}{item.match.time ? '' : ', que no tiene hora'}.</p>}
      <EventActions item={item} calendar={calendar} onDone={onClose} />
    </Sheet>
  );
}

