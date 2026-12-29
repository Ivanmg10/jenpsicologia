import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { chargeNoShow, isReport } from '../../domain/sessions';
import { monthTotals } from '../../domain/totals';
import type { IsoDate, Patient, Session, Settings } from '../../domain/types';
import { dateShort, dayLong, displayName, euros, monthLong, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { useCalendarEvents } from '../../connectors/calendar';
import { CalendarInbox } from '../../connectors/CalendarInbox';
import { inboxWindow } from '../../connectors/inbox';
import { useData } from '../../store';
import { Card, Chip } from '../../ui';
import { blockTone, ModalityChip, nameOf, OriginChip, StateChip, useNow, usePatientMap, usePaymentMethods } from '../sesiones/parts';
import { byDateTime, clock, countText, EVERY_MONTH, mondayOf, sessionState, spansOn, weekDays } from '../sesiones/schedule';
import { SessionEditor, useChangeSession } from '../sesiones/SessionEditor';
import { documentName } from '../pacientes/patients';
import { RemindersCard } from './Reminders';
import { MyTasks, TaskRow } from './Tasks';
import { todo, todoCount, type Todo } from './todo';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function Hoy() {
  const now = useNow();
  const today = todayIso(now);
  const sessions = useData((d) => d.sessions);
  const patients = useData((d) => d.patients);
  const invoices = useData((d) => d.invoices);
  const settings = useData((d) => d.settings);
  const tasks = useData((d) => d.tasks);
  const [editing, setEditing] = useState<string | null>(null);
  const calendar = useCalendarEvents(inboxWindow(today));

  // Her appointments: an informe is no appointment, so it stays out of the agenda and the week (Sesiones lists it).
  const todays = useMemo(() => sessions.filter((s) => s.date === today && !isReport(s)).sort(byDateTime), [sessions, today]);
  const totals = useMemo(() => monthTotals(sessions, today.slice(0, 7)), [sessions, today]);
  const toDo = useMemo(
    () => todo(patients, sessions, invoices, today, calendar.all, settings, tasks),
    [patients, sessions, invoices, today, calendar.all, settings, tasks],
  );
  const month = capital(monthLong(today.slice(0, 7)).split(' ')[0]);

  return (
    <>
      <PageTitle title={capital(dayLong(today))} />
      <WeekStrip sessions={sessions} today={today} hours={settings.hours} />

      <dl aria-label={`${month} hasta hoy`} className="grid grid-cols-3 rounded-card border border-line bg-surface shadow-card sm:hidden">
        <Stat label="Hechas" value={String(totals.done.count)} />
        <Stat label="Cobrado" value={euros(totals.paid.cents)} tone="text-ok-fg" />
        <Stat label="Pendiente" value={euros(totals.pending.cents)} tone="text-warn-fg" />
      </dl>
      <PhoneTodo toDo={toDo} calendar={calendar} today={today} />

      {/* On a phone the aside's cards join this column (contents): Mis tareas under Por hacer, then the day, then reminders. */}
      <div className="flex flex-wrap items-start gap-6">
        <section aria-labelledby="agenda-h" className="min-w-0 flex-[999_1_560px] max-sm:order-1 sm:rounded-card sm:border sm:border-line sm:bg-surface sm:px-6 sm:pt-5 sm:pb-6 sm:shadow-card">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-3 sm:pb-4">
            <h2 id="agenda-h" className="font-serif text-[22px] font-medium">
              {agendaTitle(settings.hours, today)}
            </h2>
            <span className="text-sm text-ink-2">{plural(todays.length, 'sesión', 'sesiones')}</span>
          </div>
          {todays.length === 0 ? (
            <p className="py-6 text-ink-2">Hoy no hay sesiones.</p>
          ) : (
            <>
              <DeskAgenda sessions={todays} now={clock(now)} onEdit={setEditing} />
              <PhoneAgenda sessions={todays} onOpen={setEditing} />
            </>
          )}
        </section>

        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6 max-sm:contents">
          <Card title={month} actions={<span className="text-sm text-muted">hasta hoy</span>} className="max-sm:hidden">
            <dl className="flex flex-col px-6">
              <Row label="Hechas">
                <span className="font-semibold">{euros(totals.done.cents)}</span>
                <span className="text-ink-2">{countText(totals.done)}</span>
              </Row>
              <Row label="Cobrado">
                <span className="font-semibold text-ok-fg">{euros(totals.paid.cents)}</span>
              </Row>
              <Row label="Pendiente">
                <span className="font-semibold text-warn-fg">{euros(totals.pending.cents)}</span>
              </Row>
            </dl>
            <div className="px-6 pt-2 pb-5">
              <Link to="/ingresos" className="text-sm font-semibold">
                Ver ingresos
              </Link>
            </div>
          </Card>
          <Card title="Por hacer" className="max-sm:hidden">
            <TodoLinks toDo={toDo} calendar={calendar} today={today} className="px-3 pb-4" />
          </Card>
          <MyTasks today={today} className="max-sm:order-3 max-sm:w-full" />
          <RemindersCard now={now} className="max-sm:order-2 max-sm:w-full" />
        </aside>
      </div>
      {editing && <SessionEditor sessionId={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function agendaTitle(hours: Settings['hours'], today: IsoDate): string {
  const spans = spansOn(hours, today);
  if (spans.length === 0) return 'Hoy';
  const start = spans.map((s) => s.start).sort()[0];
  const end = spans.map((s) => s.end).sort().at(-1);
  return `Hoy, ${start} a ${end}`;
}

function Stat({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-l border-line-soft px-3.5 py-2.5 first:border-l-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`text-xl font-semibold tabular-nums ${tone}`}>{value}</dd>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line-soft py-2.5 last:border-b-0">
      <dt className="text-ink-2">{label}</dt>
      <dd className="flex items-baseline gap-2 tabular-nums">{children}</dd>
    </div>
  );
}

function WeekStrip({ sessions, today, hours }: { sessions: Session[]; today: IsoDate; hours: Settings['hours'] }) {
  const monday = mondayOf(today);
  return (
    <section aria-label="Esta semana" className="hidden overflow-x-auto rounded-card border border-line bg-surface shadow-card sm:block">
      <div className="grid min-w-[700px] grid-cols-7">
        {weekDays(monday).map((day) => {
          const count = sessions.filter((s) => s.date === day && !isReport(s)).length;
          const working = spansOn(hours, day).length > 0;
          const isToday = day === today;
          const weekdayName = new Date(`${day}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
          const body = (
            <>
              <span className={`text-xs font-semibold tracking-[.08em] uppercase ${isToday ? '' : 'text-muted'}`}>{isToday ? `${weekdayName} · hoy` : weekdayName}</span>
              <span className="font-serif text-[26px] leading-[1.1] font-medium">{Number(day.slice(8))}</span>
              <span className={`text-[13px] tabular-nums ${isToday ? '' : count ? 'text-ink-2' : 'text-muted'}`}>
                {count ? plural(count, 'sesión', 'sesiones') : working ? 'Libre' : 'Sin consulta'}
              </span>
            </>
          );
          const cell = 'flex flex-col gap-0.5 px-4 py-3.5 border-l border-line-soft first:border-l-0';
          if (!working && !count) return <div key={day} className={`${cell} bg-surface-2 text-muted`}>{body}</div>;
          return (
            <Link
              key={day}
              to={`/sesiones?vista=semana&semana=${monday}&dia=${day}`}
              aria-current={isToday ? 'date' : undefined}
              className={`${cell} ${isToday ? 'bg-invert-bg text-invert-fg' : 'text-ink hover:bg-surface-2'}`}
            >
              {body}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

const small = 'min-h-9 rounded-lg px-3 text-sm';

/** Desktop: the day as a column of blocks, with the one-tap actions on each and a line at the current time. */
function DeskAgenda({ sessions, now, onEdit }: { sessions: Session[]; now: string; onEdit: (id: string) => void }) {
  const patients = usePatientMap();
  const discreet = useData((d) => d.ui.discreet);
  const change = useChangeSession();
  const methods = usePaymentMethods();
  // "Luego" only folds the payment buttons away for this visit; the session stays unpaid.
  const [later, setLater] = useState<Set<string>>(new Set());
  const nowAt = sessions.findIndex((s) => s.time > now);
  const nowLine = (
    <div aria-hidden="true" className="flex items-center">
      <span className="w-12 pr-2 text-xs font-bold text-accent-ink tabular-nums">{now}</span>
      <span className="ml-2 size-2 rounded-full bg-accent-ink" />
      <span className="h-0.5 flex-1 bg-accent-ink" />
    </div>
  );
  return (
    <div className="hidden sm:block">
      {sessions.map((s, i) => {
        const name = nameOf(patients, s.patientId, discreet);
        const state = sessionState(s);
        const patient = patients.get(s.patientId);
        return (
          <div key={s.id}>
            {i === nowAt && nowLine}
            <div className="flex gap-4 border-t border-line-soft py-1.5">
              <span className="w-12 flex-none pt-1.5 text-sm font-semibold text-ink-2 tabular-nums">{s.time || <span className="text-xs font-normal whitespace-nowrap text-ink-2">Sin hora</span>}</span>
              <div className={`flex min-h-[94px] min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border px-4 py-3 ${blockTone[state]}`}>
                <span className="flex min-w-0 flex-col gap-1">
                  {patient ? (
                    <Link to={`/pacientes/${patient.id}`} className="text-base font-semibold text-ink hover:underline">
                      {name}
                    </Link>
                  ) : (
                    <span className="text-base font-semibold">{name}</span>
                  )}
                  <span className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
                    <ModalityChip modality={s.modality} />
                    <OriginChip session={s} />
                    <span className="tabular-nums">{(s.note ? `${s.note} · ` : '') + euros(s.priceCents)}</span>
                  </span>
                </span>
                <span className="flex flex-wrap items-center justify-end gap-2">
                  {state === 'upcoming' && s.modality === 'online' && patient?.meetLink && (
                    <a href={patient.meetLink} target="_blank" rel="noreferrer" aria-label={`Entrar en Meet con ${name}`} className={`${small} inline-flex items-center gap-1.5 border border-field bg-surface font-semibold text-ink no-underline hover:bg-surface-2`}>
                      <Icon name="video" size={16} />
                      Meet
                    </a>
                  )}
                  {state === 'upcoming' && (
                    <>
                      <button type="button" className={`${small} text-ink-2 hover:bg-surface-2`} onClick={() => change(s, { status: 'noShow', payment: null, noShowBillable: false }, `${name}: no acude`)}>
                        No acude
                      </button>
                      <button type="button" className={`${small} border border-ok-fg bg-surface px-4 font-semibold text-ok-fg hover:bg-surface-2`} onClick={() => change(s, { status: 'done', payment: null, noShowBillable: false }, `${name}: hecha`)}>
                        Hecha
                      </button>
                    </>
                  )}
                  {s.status === 'noShow' && state !== 'noShow' && <Chip tone="miss">No acude</Chip>}
                  {state === 'unpaid' && !later.has(s.id) && (
                    <span role="group" aria-label={`Cobro de ${name}`} className="flex flex-wrap items-center justify-end gap-2">
                      <span className="text-[13px] font-semibold text-warn-fg">Cobro</span>
                      {methods.offer().map((m) => (
                        <button key={m.id} type="button" className={`${small} border border-field bg-surface text-ink hover:bg-surface-2`} onClick={() => change(s, { payment: m.id }, `${name}: cobrado ${euros(s.priceCents)} · ${m.label}`)}>
                          {m.label}
                        </button>
                      ))}
                      <button type="button" className={`${small} text-ink-2 hover:bg-surface-2`} onClick={() => setLater(new Set(later).add(s.id))}>
                        Luego
                      </button>
                    </span>
                  )}
                  {state === 'unpaid' && later.has(s.id) && <Chip tone="warn">Por cobrar</Chip>}
                  {(state === 'paid' || state === 'noShow') && <StateChip session={s} />}
                  {state === 'noShow' && (
                    // She charges a no-show not cancelled in time: one tap, then this block offers the Cobro buttons.
                    <button type="button" className={`${small} border border-field bg-surface text-ink hover:bg-surface-2`} onClick={() => change(s, chargeNoShow(true), `${name}: se cobra igualmente`)}>
                      Cobrar igualmente
                    </button>
                  )}
                  <button type="button" aria-label={`Editar sesión de ${name}`} title="Editar" onClick={() => onEdit(s.id)} className="grid size-9 place-items-center rounded-lg text-ink-2 hover:bg-surface-2 hover:text-ink">
                    <Icon name="ellipsis" />
                  </button>
                </span>
              </div>
            </div>
          </div>
        );
      })}
      {nowAt === -1 && nowLine}
    </div>
  );
}

/** Phone: one card per session; a tap opens the sheet to record it. */
function PhoneAgenda({ sessions, onOpen }: { sessions: Session[]; onOpen: (id: string) => void }) {
  const patients = usePatientMap();
  const discreet = useData((d) => d.ui.discreet);
  const next = sessions.find((s) => s.status === 'upcoming');
  return (
    <div className="flex flex-col gap-2.5 sm:hidden">
      {sessions.map((s) => (
        <button
          key={s.id}
          type="button"
          aria-haspopup="dialog"
          onClick={() => onOpen(s.id)}
          className={`flex min-h-[84px] w-full items-center gap-3 rounded-card bg-surface py-3 pr-3 pl-4 text-left shadow-card hover:bg-surface-2 ${s === next ? 'border-2 border-accent-ink' : 'border border-line'}`}
        >
          <span className="flex w-14 flex-none flex-col gap-0.5">
            <span className="text-[19px] leading-tight font-semibold tabular-nums">{s.time || <span className="text-sm whitespace-nowrap text-ink-2">Sin hora</span>}</span>
            {s === next && <span className="text-[11px] font-bold tracking-wide text-accent-ink uppercase">Siguiente</span>}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="truncate text-[17px] leading-tight font-semibold">{nameOf(patients, s.patientId, discreet)}</span>
            <span className="flex flex-wrap items-center gap-1.5 text-[13px] text-ink-2">
              <ModalityChip modality={s.modality} />
              <span className="tabular-nums">{euros(s.priceCents)}</span>
              {s.note && <span>{s.note}</span>}
              {s.status !== 'upcoming' && <StateChip session={s} />}
            </span>
          </span>
          <span className="text-muted">
            <Icon name="chevron" size={20} />
          </span>
        </button>
      ))}
    </div>
  );
}

type Calendar = ReturnType<typeof useCalendarEvents>;

function PhoneTodo({ toDo, calendar, today }: { toDo: Todo; calendar: Calendar; today: IsoDate }) {
  const [open, setOpen] = useState(false);
  const count = todoCount(toDo);
  if (count === 0 && toDo.hiddenCalendar.length === 0) return null;
  return (
    <section aria-label="Por hacer" className="overflow-hidden rounded-card border border-line bg-surface shadow-card sm:hidden">
      <button type="button" aria-expanded={open} aria-controls="por-hacer" onClick={() => setOpen(!open)} className="flex min-h-12 w-full items-center gap-3 pr-3.5 pl-4 text-left hover:bg-surface-2">
        <span aria-hidden="true" className="size-2.5 flex-none rounded-full bg-warn-dot" />
        <span className="flex-1 font-semibold">Por hacer</span>
        {count > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-warn-bg px-2 text-[13px] font-bold text-warn-fg tabular-nums">{count}</span>}
        <span className="text-muted">
          <Icon name={open ? 'up' : 'down'} />
        </span>
      </button>
      {open && <TodoLinks toDo={toDo} calendar={calendar} today={today} id="por-hacer" className="border-t border-line-soft px-2 py-1" />}
    </section>
  );
}

function TodoLinks({ toDo, calendar, today, id, className }: { toDo: Todo; calendar: Calendar; today: IsoDate; id?: string; className: string }) {
  const discreet = useData((d) => d.ui.discreet);
  const missing: Patient[] = toDo.missingDni;
  const item = 'flex min-h-11 items-center gap-3 rounded-control px-3 text-ink hover:bg-surface-2';
  const dot = (tone: string) => <span aria-hidden="true" className={`size-2 flex-none rounded-full ${tone}`} />;
  const calendarRows = <CalendarInbox items={toDo.calendar} hidden={toDo.hiddenCalendar} calendar={calendar} />;
  if (todoCount(toDo) === 0)
    return (
      <div id={id} className={`flex flex-col ${className}`}>
        <p className="px-3 py-2 text-ink-2">Todo al día.</p>
        {calendarRows}
      </div>
    );
  return (
    <div id={id} className={`flex flex-col ${className}`}>
      {missing.length > 0 && (
        <Link to={missing.length === 1 ? `/pacientes/${missing[0].id}` : '/pacientes?filtro=sindocumento'} className={item}>
          {dot('bg-miss-fg')}
          <span className="flex-1">{missing.length === 1 ? `Falta el ${documentName(missing)} de ${displayName(missing[0], discreet)}` : `${missing.length} pacientes sin ${documentName(missing)}`}</span>
          <Icon name="chevron" />
        </Link>
      )}
      {toDo.unmarked.count > 0 && (
        <Link to={`/sesiones?mes=${EVERY_MONTH}&filtro=sinmarcar`} className={item}>
          {dot('bg-warn-dot')}
          <span className="flex-1">{plural(toDo.unmarked.count, 'sesión sin marcar', 'sesiones sin marcar')}</span>
          <Icon name="chevron" />
        </Link>
      )}
      {toDo.unpaid.count > 0 && (
        <Link to={`/sesiones?mes=${EVERY_MONTH}&filtro=sincobrar`} className={item}>
          {dot('bg-warn-dot')}
          <span className="flex-1">{plural(toDo.unpaid.count, 'cobro pendiente', 'cobros pendientes')}</span>
          <span className="font-semibold text-warn-fg tabular-nums">{euros(toDo.unpaid.cents)}</span>
          <Icon name="chevron" />
        </Link>
      )}
      {toDo.closeToday && (
        <Link to={`/facturas/cerrar/${toDo.closeToday}`} className={item}>
          {dot('bg-accent')}
          <span className="flex-1">Hoy toca facturar {monthLong(toDo.closeToday).split(' ')[0]}</span>
          <Icon name="chevron" />
        </Link>
      )}
      {toDo.closeMonth && (
        <Link to={`/facturas/cerrar/${toDo.closeMonth}`} className={item}>
          {dot('bg-accent')}
          <span className="flex-1">Facturas de {monthLong(toDo.closeMonth).split(' ')[0]}</span>
          <Icon name="chevron" />
        </Link>
      )}
      {toDo.clinic && (
        <Link to={`/facturas/cerrar/${toDo.clinic.month}`} className={item}>
          {dot(toDo.clinic.late ? 'bg-miss-fg' : 'bg-accent')}
          <span className="flex flex-1 flex-col py-1.5 leading-snug">
            Factura de la clínica de {monthLong(toDo.clinic.month).split(' ')[0]}
            <span className={`text-[13px] tabular-nums ${toDo.clinic.late ? 'font-semibold text-miss-fg' : 'text-ink-2'}`}>
              {toDo.clinic.late ? `Fuera de plazo: era hasta el ${dateShort(toDo.clinic.dueBy).slice(0, 5)}` : `Hasta el ${dateShort(toDo.clinic.dueBy).slice(0, 5)}`}
            </span>
          </span>
          <Icon name="chevron" />
        </Link>
      )}
      {toDo.backup && (
        <Link to="/ajustes/datos" className={item}>
          {dot('bg-accent')}
          <span className="flex flex-1 flex-col py-1.5 leading-snug">
            Descargar la copia del mes
            <span className="text-[13px] text-ink-2 tabular-nums">{toDo.backup.last ? `Última: ${dateShort(toDo.backup.last)}` : 'Aún no hay ninguna'}</span>
          </span>
          <Icon name="chevron" />
        </Link>
      )}
      {toDo.tasks.length > 0 && (
        <ul aria-label="Tareas para hoy" className="flex flex-col">
          {toDo.tasks.map((t) => (
            <TaskRow key={t.id} task={t} today={today} />
          ))}
        </ul>
      )}
      {calendarRows}
    </div>
  );
}
