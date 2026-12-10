import type { Settings, WorkingDay } from '../../../domain/types';
import { Icon } from '../../../Icon';
import { Switch } from '../../../ui';
import { dayProblem, numberOrNaN, weekdayNames } from '../fields';
import { Group, MoneyField, SaveBar, SectionCard, UnitField, useSettingsForm, Warn } from '../form';
import { hoursToSave } from '../prepare';

// Ajustes > Sesiones y horario: her prices, the length of a session and her week. Bienvenida asks for the same fields.

type Sessions = Pick<Settings, 'prices' | 'hours'>;

/**
 * Ranges a weekday starts with when she switches it on: its own saved hours (switched off and on again, nothing changed),
 * else those of the closest open day before it, else a morning.
 */
export function rangesFor(weekday: number, days: WorkingDay[], saved: WorkingDay[]): Pick<WorkingDay, 'start' | 'end'>[] {
  const own = saved.filter((d) => d.weekday === weekday).map(({ start, end }) => ({ start, end }));
  if (own.length) return own;
  const open = [...new Set(days.map((d) => d.weekday))];
  const source = open.filter((d) => d < weekday).at(-1) ?? open[0];
  const ranges = days.filter((d) => d.weekday === source).map(({ start, end }) => ({ start, end }));
  return ranges.length ? ranges : [{ start: '10:00', end: '14:00' }];
}

const minutesOk = (hours: Sessions['hours']) => Number.isInteger(hours.sessionMinutes) && hours.sessionMinutes > 0;

/** Something stops these from saving: a price that is not one, no session length, a day whose hours do not work. */
export function sessionsBlocked({ prices, hours }: Sessions): boolean {
  // An informe's price is optional: empty, each informe takes the price she types.
  const days = weekdayNames.map((_, i) => hours.days.filter((d) => d.weekday === i + 1));
  return Number.isNaN(prices.online) || Number.isNaN(prices.inPerson) || Number.isNaN(prices.report ?? 0) || !minutesOk(hours) || days.some((ranges) => dayProblem(ranges) !== null);
}

/** Her prices, the session length and the weekly hours, as fields; `saved` is her saved week. */
export function SessionsFields({ value, saved, onChange }: { value: Sessions; saved: WorkingDay[]; onChange: (patch: Partial<Sessions>) => void }) {
  const { prices, hours } = value;
  const setDay = (weekday: number, ranges: Pick<WorkingDay, 'start' | 'end'>[]) =>
    onChange({ hours: { ...hours, days: [...hours.days.filter((d) => d.weekday !== weekday), ...ranges.map((r) => ({ weekday, ...r }))] } });
  const week = weekdayNames.map((name, i) => {
    const weekday = i + 1;
    const ranges = hours.days.filter((d) => d.weekday === weekday);
    return { name, weekday, ranges, problem: dayProblem(ranges) };
  });
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyField id="ses-online" label="Precio online" cents={prices.online} onChange={(online) => onChange({ prices: { ...prices, online } })} />
        <MoneyField id="ses-presencial" label="Precio presencial" cents={prices.inPerson} onChange={(inPerson) => onChange({ prices: { ...prices, inPerson } })} />
        <MoneyField
          optional
          id="ses-informe"
          label="Precio informe"
          cents={prices.report ?? null}
          onChange={(report) => onChange({ prices: report === null ? { online: prices.online, inPerson: prices.inPerson } : { ...prices, report } })}
          hint={<span className="text-xs text-muted">Opcional: si lo dejas vacío, lo escribes en cada informe</span>}
        />
        <UnitField
          id="ses-duracion"
          label="Duración"
          unit="min"
          type="number"
          inputMode="numeric"
          min={1}
          value={Number.isNaN(hours.sessionMinutes) ? '' : hours.sessionMinutes}
          onChange={(e) => onChange({ hours: { ...hours, sessionMinutes: numberOrNaN(e.target.value) } })}
          hint={!minutesOk(hours) && <Warn>Escribe los minutos</Warn>}
        />
      </div>

      <Group title="Horario semanal">
        <ul className="flex flex-col">
          {week.map(({ name, weekday, ranges, problem }) => (
            <li key={weekday} className="flex flex-wrap items-start gap-x-4 gap-y-2 border-t border-line-soft py-3 first:border-t-0">
              <div className="w-full sm:w-44 sm:shrink-0">
                <Switch
                  id={`dia-${weekday}`}
                  label={<span className="font-semibold">{name}</span>}
                  checked={ranges.length > 0}
                  onChange={(on) => setDay(weekday, on ? rangesFor(weekday, hours.days, saved) : [])}
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                {ranges.length === 0 && <span className="flex min-h-11 items-center text-sm text-muted">Sin consulta</span>}
                {ranges.map((r, i) => (
                  <span key={i} className="flex items-center gap-2">
                    <input
                      type="time"
                      aria-label={`${name}, desde`}
                      value={r.start}
                      onChange={(e) => setDay(weekday, ranges.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))}
                      className="min-h-11 min-w-0 flex-1 rounded-control border border-field bg-surface px-3 text-ink tabular-nums sm:max-w-36"
                    />
                    <span aria-hidden="true" className="text-ink-2">
                      a
                    </span>
                    <input
                      type="time"
                      aria-label={`${name}, hasta`}
                      value={r.end}
                      onChange={(e) => setDay(weekday, ranges.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))}
                      className="min-h-11 min-w-0 flex-1 rounded-control border border-field bg-surface px-3 text-ink tabular-nums sm:max-w-36"
                    />
                    <button
                      type="button"
                      aria-label={`Quitar tramo de ${r.start || '…'} a ${r.end || '…'}, ${name}`}
                      onClick={() => setDay(weekday, ranges.filter((_, j) => j !== i))}
                      className="grid size-11 place-items-center rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  </span>
                ))}
                {ranges.length > 0 && (
                  <button
                    type="button"
                    aria-label={`Añadir tramo, ${name}`}
                    onClick={() => setDay(weekday, [...ranges, { start: '', end: '' }])}
                    className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-control px-2 text-sm font-semibold text-ink-2 hover:bg-surface-2 hover:text-ink"
                  >
                    <Icon name="plus" size={16} strokeWidth={2} />
                    Tramo
                  </button>
                )}
                {problem && <Warn>{problem}</Warn>}
              </div>
            </li>
          ))}
        </ul>
      </Group>
    </>
  );
}

export function Sesiones() {
  const f = useSettingsForm('sesiones', ['prices', 'hours'], hoursToSave);
  return (
    <SectionCard id="sesiones" title="Sesiones y horario">
      <SessionsFields value={f.value} saved={f.settings.hours.days} onChange={f.set} />
      <SaveBar dirty={f.dirty} blocked={sessionsBlocked(f.value)} onSave={() => f.save()} />
    </SectionCard>
  );
}
