import type { InboxEvent } from '../../../supabase/functions/_shared/contract';
import { inboxItems, type InboxItem } from '../../connectors/inbox';
import { lastDayOfMonth } from '../../domain/invoices';
import { isCurrent } from '../../domain/patientStatus';
import { toInvoice } from '../../domain/sessions';
import type { Invoice, IsoDate, Month, Patient, Session, Settings, Task } from '../../domain/types';
import { clinicPending, invoicedIds, type ClinicDue } from '../facturas/billing';
import { missingDni } from '../pacientes/patients';
import { addMonths, isUnmarked, isUnpaid } from '../sesiones/schedule';
import { dueTasks } from './tasks';

export interface Todo {
  /** Current patients (Activo or Seguimiento, not archived) whose invoice would lack a DNI. */
  missingDni: Patient[];
  /** Days already past whose session nobody marked Hecha or No acude, any month: Sesiones lists them all under Sin marcar. */
  unmarked: { count: number };
  /** Held and not paid, any month: Sesiones lists them all under Sin cobrar (EVERY_MONTH). */
  unpaid: { count: number; cents: number };
  /** Last month, while it has sessions no invoice covers yet. */
  closeMonth: Month | null;
  /** This month on its last day, the day its invoices go out at the latest (RD 1619/2012 art. 13.2), while a session in it has none. */
  closeToday: Month | null;
  /** The clinic's invoice still to issue, with its deadline, the 15th of the next month (art. 13.2). */
  clinic: ClinicDue | null;
  /** Events in her Google Calendar no session owns yet: Registrar or Enlazar. */
  calendar: InboxItem[];
  /** Those she said are not sessions, under "Ver ocultos"; not counted. */
  hiddenCalendar: InboxItem[];
  /** Her own tasks (Mis tareas) due today or earlier and not done. */
  tasks: Task[];
  /** Her monthly copy is due (backupDue), with the day of the last one. */
  backup: { last: IsoDate | null } | null;
}

/**
 * Whether her copy is due: the database plan keeps none, so she downloads one a month (Ajustes > Datos y copia). Due on
 * the same day of the next month, or that month's last day when it is shorter, and at once while there is none.
 */
export function backupDue(last: IsoDate | undefined, today: IsoDate): boolean {
  if (!last) return true;
  const next = addMonths(last.slice(0, 7), 1);
  const sameDay = `${next}-${last.slice(8)}`;
  const lastDay = lastDayOfMonth(next);
  return today >= (sameDay < lastDay ? sameDay : lastDay);
}

/**
 * `events`: her calendar's events no session owns, those she hid flagged (none while Google Calendar is not connected). From `settings`: the
 * last month she invoiced outside the panel, whose sessions ask for no close, her clinic and her last copy. `tasks`: her Mis tareas.
 */
export function todo(
  patients: Patient[],
  sessions: Session[],
  invoices: Invoice[],
  today: IsoDate,
  events: InboxEvent[] = [],
  settings: Partial<Pick<Settings, 'billedOutsideUntil' | 'clinic' | 'clinicSkipped' | 'lastBackup'>> = {},
  tasks: Task[] = [],
): Todo {
  const { billedOutsideUntil } = settings;
  // Her visible events match first; those she hid only against the sessions they left, so a hidden event never takes the
  // session a visible one names.
  const shown = inboxItems(events.filter((e) => !e.hidden), sessions, patients);
  const takenIds = new Set(shown.flatMap((i) => (i.match ? [i.match.id] : [])));
  const calendar = [...shown, ...inboxItems(events.filter((e) => e.hidden), sessions.filter((s) => !takenIds.has(s.id)), patients)];
  const unpaid = sessions.filter(isUnpaid);
  const unmarked = sessions.filter((s) => isUnmarked(s, today));
  const thisMonth = today.slice(0, 7);
  const lastMonth = addMonths(thisMonth, -1);
  // A month is due while a session in it is still to invoice: before its close, and again when one is added after an
  // early close (a late session gets an invoice of its own, Cerrar el mes).
  const covered = invoicedIds(invoices);
  const due = (month: Month) => sessions.some((s) => s.date.startsWith(month) && toInvoice(s, billedOutsideUntil) && !covered.has(s.id));
  return {
    missingDni: patients.filter((p) => isCurrent(p) && missingDni(p)),
    unmarked: { count: unmarked.length },
    unpaid: { count: unpaid.length, cents: unpaid.reduce((t, s) => t + s.priceCents, 0) },
    closeMonth: due(lastMonth) ? lastMonth : null,
    closeToday: today === lastDayOfMonth(thisMonth) && due(thisMonth) ? thisMonth : null,
    clinic: clinicPending(settings, invoices, today),
    calendar: calendar.filter((i) => !i.event.hidden),
    hiddenCalendar: calendar.filter((i) => i.event.hidden),
    tasks: dueTasks(tasks, today),
    backup: patients.length > 0 && backupDue(settings.lastBackup, today) ? { last: settings.lastBackup ?? null } : null,
  };
}

/** How many lines the Por hacer card shows. */
export const todoCount = (t: Todo): number =>
  (t.missingDni.length ? 1 : 0) + (t.unmarked.count ? 1 : 0) + (t.unpaid.count ? 1 : 0) + (t.closeMonth ? 1 : 0) + (t.closeToday ? 1 : 0) + (t.clinic ? 1 : 0) + (t.backup ? 1 : 0) + t.calendar.length + t.tasks.length;
