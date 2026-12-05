import { useEffect, useState } from 'react';
import { type CalendarChoices, defaultCalendarChoices, eventTitle } from '../../../supabase/functions/_shared/calendarEvent';
import type { CalendarInfo } from '../../../supabase/functions/_shared/contract';
import { listCalendars } from '../../connectors/calendar';
import { problem } from '../../connectors/messages';
import { ConnectButton, ConnectionState, Disconnect, SyncStatus } from '../../connectors/parts';
import { useConnectReturn, useConnectors } from '../../connectors/status';
import { originOf } from '../../domain/labels';
import { dayShort, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { actions, useData } from '../../store';
import { Chip, Segmented, Switch, useToast } from '../../ui';
import { BackToWizard } from '../bienvenida/Bienvenida';
import { clock, nextSession } from '../sesiones/schedule';
import { addMinutes } from './fields';
import { BackLink, SectionCard, SelectField } from './form';

/** Ajustes > Conexiones > Calendario: connect Google Calendar, choose where and how sessions appear, and Doctoralia. */
export function Calendario() {
  useConnectReturn('google');
  const { available, google } = useConnectors();
  const connected = !!google && !google.broken;
  const saved = useData((d) => d.settings.googleCalendar);
  const choices: CalendarChoices = saved ?? defaultCalendarChoices;
  const minutes = useData((d) => d.settings.hours.sessionMinutes);
  const sessions = useData((d) => d.sessions);
  const patients = useData((d) => d.patients);
  const toast = useToast();
  const [calendars, setCalendars] = useState<CalendarInfo[] | null>(null);
  useEffect(() => {
    if (!connected) return setCalendars(null);
    listCalendars().then(setCalendars, (error) => toast(problem(error)));
  }, [connected]);

  // One tap saves; Deshacer puts back what was there.
  const choose = (patch: Partial<CalendarChoices>, said: string) => {
    actions.saveSettings({ googleCalendar: { ...choices, ...patch } });
    toast(said, () => actions.saveSettings({ googleCalendar: saved }));
  };

  const now = new Date();
  const today = todayIso(now);
  const next = nextSession(sessions, today, clock(now));
  const patient = next && patients.find((p) => p.id === next.patientId);
  const calendarName = choices.calendar ? (calendars?.find((c) => c.id === choices.calendar)?.name ?? 'Otro calendario') : 'Principal';
  const doctoralia = sessions.filter((s) => originOf(s) === 'doctoralia' && s.date.startsWith(today.slice(0, 7))).length;

  return (
    <>
      <div className="flex flex-col gap-1">
        <BackToWizard step="calendario">
          <BackLink to="/ajustes/conexiones">Ajustes · Conexiones</BackLink>
        </BackToWizard>
        <PageTitle title="Calendario" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr] lg:items-start">
        <SectionCard id="gcal" title="Google Calendar">
          <div className="-mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <ConnectionState status={google} available={available} />
            {google?.account && <span className="text-sm text-ink-2">{google.account}</span>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {connected && calendars && (
              <SelectField id="gcal-calendario" label="Calendario" value={choices.calendar} onChange={(calendar) => choose({ calendar }, 'Calendario cambiado')}>
                {calendars.map((c) => (
                  <option key={c.id} value={c.primary ? '' : c.id}>
                    {c.primary ? `Principal · ${c.name}` : c.name}
                  </option>
                ))}
              </SelectField>
            )}
            <div className="flex flex-col gap-1.5">
              <span className="text-sm text-ink-2">Qué se ve en el calendario</span>
              <div className="self-start">
                <Segmented
                  label="Qué se ve en el calendario"
                  value={choices.eventTitle}
                  options={[
                    { value: 'name', label: 'Nombre' },
                    { value: 'initials', label: 'Iniciales' },
                  ]}
                  onChange={(value) => value !== choices.eventTitle && choose({ eventTitle: value }, value === 'name' ? 'Se verá el nombre' : 'Se verán las iniciales')}
                />
              </div>
            </div>
          </div>
          {next && patient && (
            <div className="flex items-stretch gap-3 rounded-control bg-surface-2 p-3">
              <span aria-hidden="true" className="w-1 rounded-full bg-info-dot" />
              <span className="flex flex-col">
                <span className="text-sm text-ink-2 tabular-nums">
                  {dayShort(next.date)} · {next.time} a {addMinutes(next.time, minutes)} · {calendarName}
                </span>
                <span className="font-semibold text-ink">{eventTitle(patient.name, choices.eventTitle)}</span>
              </span>
            </div>
          )}
          <Switch
            id="gcal-crear"
            label="Crear el evento al guardar una sesión"
            checked={choices.createOnSave}
            onChange={(createOnSave) => choose({ createOnSave }, createOnSave ? 'Cada sesión nueva irá al calendario' : 'Las sesiones nuevas no irán al calendario')}
          />
          {google && <SyncStatus status={google} />}
          <div className="flex flex-wrap items-center gap-3 border-t border-line-soft pt-5">
            {connected ? <Disconnect provider="google" name="Google Calendar" /> : <ConnectButton provider="google" again={!!google?.broken} disabled={!available} />}
          </div>
        </SectionCard>

        <section aria-labelledby="h-doctoralia" className="flex flex-col gap-3 rounded-card border border-line bg-surface px-6 py-6 shadow-card">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="grid size-11 place-items-center rounded-xl bg-surface-2 text-ink-2">
              <Icon name="calendar" size={20} strokeWidth={1.8} />
            </span>
            <h2 id="h-doctoralia" className="font-serif text-[22px] font-medium text-ink">
              Doctoralia
            </h2>
          </div>
          <span>
            <Chip>Sin conexión directa</Chip>
          </span>
          <p className="text-ink-2">Apunta cada reserva en el panel con Origen: Doctoralia y va sola a tu Google Calendar.</p>
          <p className="text-sm text-muted tabular-nums">
            {doctoralia === 1 ? '1 reserva' : `${doctoralia} reservas`} de Doctoralia este mes
          </p>
        </section>
      </div>
    </>
  );
}
