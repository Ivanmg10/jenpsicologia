import { useMemo } from 'react';
import { Link } from 'react-router';
import { touch } from '../../device';
import { reminders, remindersOf, whatsAppLink, type Reminder } from '../../domain/reminders';
import type { IsoDate } from '../../domain/types';
import { dayShort, displayName, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { actions, useData } from '../../store';
import { Card, Chip, useToast } from '../../ui';
import { addDays } from '../sesiones/schedule';

const when = (date: IsoDate, today: IsoDate) => (date === today ? 'Hoy' : date === addDays(today, 1) ? 'Mañana' : dayShort(date));

/**
 * Hoy > Recordatorios: the sessions within her window (Ajustes > Recordatorios) still to remind, each one tap from a
 * WhatsApp chat with her message written; the tap marks it reminded (Deshacer takes that back). Reminded ones fold away;
 * patients with no number are listed with a link to their file.
 */
export function RemindersCard({ now, className = '' }: { now: Date; className?: string }) {
  const sessions = useData((d) => d.sessions);
  const patients = useData((d) => d.patients);
  const settings = useData((d) => d.settings);
  const discreet = useData((d) => d.ui.discreet);
  const toast = useToast();
  const config = remindersOf(settings);
  const list = useMemo(() => reminders(sessions, patients, now, config), [sessions, patients, now, config.template, config.templateMinor, config.windowHours]);
  const today = todayIso(now);
  const line = (r: Reminder) => `${when(r.session.date, today)} · ${r.session.time}`;
  const nameOf = (r: Reminder) => displayName(r.patient, discreet);

  const remind = (r: Reminder) => {
    actions.updateSession(r.session.id, { remindedAt: new Date().toISOString(), reminderChannel: 'whatsapp' });
    toast(`Recordado: ${nameOf(r)}`, () => actions.saveSession(r.session));
  };

  const row = 'flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-control px-3 py-1.5';
  const empty = list.due.length + list.reminded.length + list.noPhone.length === 0;
  return (
    <Card title="Recordatorios" actions={<span className="text-sm text-muted">próximas {config.windowHours} h</span>} className={className}>
      <div className="flex flex-col px-3 pb-4">
        {empty && <p className="px-3 py-2 text-ink-2">Nada que recordar.</p>}
        {list.due.length > 0 && (
          <ul aria-label="Por recordar" className="flex flex-col">
            {list.due.map((r) => (
              <li key={r.session.id} className={row}>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold break-words text-ink">{nameOf(r)}</span>
                  <span className="text-[13px] text-ink-2 tabular-nums">{line(r)}</span>
                </span>
                <a
                  href={whatsAppLink(r.phone!, r.text, touch())}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => remind(r)}
                  // A middle click opens the chat too.
                  onAuxClick={(e) => e.button === 1 && remind(r)}
                  aria-label={`WhatsApp a ${nameOf(r)}`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-control border border-ok-fg bg-surface px-3 text-sm font-semibold text-ok-fg hover:bg-surface-2 sm:min-h-9"
                >
                  <Icon name="phone" size={16} />
                  WhatsApp
                </a>
              </li>
            ))}
          </ul>
        )}
        {list.noPhone.length > 0 && (
          <div className="mt-1 flex flex-col">
            <h3 className="px-3 pt-2 pb-1 text-[13px] font-semibold tracking-[.08em] text-muted uppercase">Sin teléfono</h3>
            <ul aria-label="Sin teléfono" className="flex flex-col">
              {list.noPhone.map((r) => (
                <li key={r.session.id}>
                  <Link to={`/pacientes/${r.patient.id}`} className={`${row} text-ink hover:bg-surface-2`}>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-semibold break-words">{nameOf(r)}</span>
                      <span className="text-[13px] text-ink-2 tabular-nums">{line(r)}</span>
                    </span>
                    <span className="text-sm text-ink-2">{r.patient.tutor ? 'Falta el del tutor' : 'Añadir'}</span>
                    <Icon name="chevron" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {list.reminded.length > 0 && (
          <details className="group mt-1">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control px-3 text-sm font-semibold text-ink-2 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
              <span className="transition-transform group-open:rotate-90">
                <Icon name="chevron" size={16} />
              </span>
              Recordados ({list.reminded.length})
            </summary>
            <ul aria-label="Recordados" className="flex flex-col">
              {list.reminded.map((r) => (
                <li key={r.session.id} className={row}>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="break-words text-ink">{nameOf(r)}</span>
                    <span className="text-[13px] text-ink-2 tabular-nums">{line(r)}</span>
                  </span>
                  <Chip tone="ok">
                    <Icon name="check" size={12} />
                    {r.session.reminderChannel === 'email' ? 'Recordado por email' : 'Recordado'}
                  </Chip>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </Card>
  );
}
