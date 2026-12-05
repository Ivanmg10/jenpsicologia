import type { InboxEvent } from '../../../supabase/functions/_shared/contract';
import { inboxItems, type InboxItem } from '../../connectors/inbox';
import { lastDayOfMonth } from '../../domain/invoices';
import { isCurrent } from '../../domain/patientStatus';
import { toInvoice } from '../../domain/sessions';
import type { Invoice, IsoDate, Month, Patient, Session, Settings, Task } from '../../domain/types';
import { clinicPending, type ClinicDue } from '../facturas/billing';
import { missingDni } from '../pacientes/patients';
import { addMonths, isUnpaid } from '../sesiones/schedule';
import { dueTasks } from './tasks';

export interface Todo {
  /** Current patients (Activo or Seguimiento, not archived) whose invoice would lack a DNI. */
  missingDni: Patient[];
  /** Days already past whose session nobody marked Hecha or No acude; `month` is the latest with one. */
  unmarked: { count: number; month: Month | null };
  /** Held and not paid, any month; `month` is the latest month with one, to open Sesiones on. */
  unpaid: { count: number; cents: number; month: Month | null };
  /** Last month, while it has sessions to invoice and no invoice yet. */
  closeMonth: Month | null;
  /** This month on its last day, the day its invoices go out (RD 1619/2012 art. 13.2), while it has none yet. */
  closeToday: Month | null;
  /** The clinic's invoice still to issue, with its deadline, the 15th of the next month (art. 13.2). */
  clinic: ClinicDue | null;
  /** Events in her Google Calendar no session owns yet: Registrar or Enlazar. */
  calendar: InboxItem[];
  /** Those she said are not sessions, under "Ver ocultos"; not counted. */
  hiddenCalendar: InboxItem[];
  /** Her own tasks (Mis tareas) due today or earlier and not done. */
  tasks: Task[];
}

/**
 * `events`: her calendar's events no session owns, those she hid flagged (none while Google Calendar is not connected). From `settings`: the
 * last month she invoiced outside the panel, whose sessions ask for no close, and her clinic. `tasks`: her Mis tareas.
 */
export function todo(
  patients: Patient[],
  sessions: Session[],
  invoices: Invoice[],
  today: IsoDate,
  events: InboxEvent[] = [],
  settings: Partial<Pick<Settings, 'billedOutsideUntil' | 'clinic' | 'clinicSkipped'>> = {},
  tasks: Task[] = [],
): Todo {
  const { billedOutsideUntil } = settings;
  // Her visible events match first; those she hid only against the sessions they left, so a hidden event never takes the
  // session a visible one names.
  const shown = inboxItems(events.filter((e) => !e.hidden), sessions, patients);
  const takenIds = new Set(shown.flatMap((i) => (i.match ? [i.match.id] : [])));
  const calendar = [...shown, ...inboxItems(events.filter((e) => e.hidden), sessions.filter((s) => !takenIds.has(s.id)), patients)];
  const unpaid = sessions.filter(isUnpaid);
  const unmarked = sessions.filter((s) => s.status === 'upcoming' && s.kind !== 'report' && s.date < today);
  const latest = (list: Session[]) => list.reduce<Month | null>((m, s) => (m && m > s.date.slice(0, 7) ? m : s.date.slice(0, 7)), null);
  const thisMonth = today.slice(0, 7);
  const lastMonth = addMonths(thisMonth, -1);
  const due = (month: Month) =>
    sessions.some((s) => s.date.startsWith(month) && toInvoice(s, billedOutsideUntil)) && !invoices.some((i) => i.month === month && i.kind === 'patient');
  return {
    missingDni: patients.filter((p) => isCurrent(p) && missingDni(p)),
    unmarked: { count: unmarked.length, month: latest(unmarked) },
    unpaid: { count: unpaid.length, cents: unpaid.reduce((t, s) => t + s.priceCents, 0), month: latest(unpaid) },
    closeMonth: due(lastMonth) ? lastMonth : null,
    closeToday: today === lastDayOfMonth(thisMonth) && due(thisMonth) ? thisMonth : null,
    clinic: clinicPending(settings, invoices, today),
    calendar: calendar.filter((i) => !i.event.hidden),
    hiddenCalendar: calendar.filter((i) => i.event.hidden),
    tasks: dueTasks(tasks, today),
  };
}

/** How many lines the Por hacer card shows. */
export const todoCount = (t: Todo): number =>
  (t.missingDni.length ? 1 : 0) + (t.unmarked.count ? 1 : 0) + (t.unpaid.count ? 1 : 0) + (t.closeMonth ? 1 : 0) + (t.closeToday ? 1 : 0) + (t.clinic ? 1 : 0) + t.calendar.length + t.tasks.length;
