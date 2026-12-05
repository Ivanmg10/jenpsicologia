import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import type { ConnectorStatus } from '../../../supabase/functions/_shared/contract';
import { changeEmail, changePassword, googleLinked, linkGoogle, useAuth } from '../../auth';
import { ConnectionState } from '../../connectors/parts';
import { useConnectors } from '../../connectors/status';
import { spanishDniIsValid } from '../../domain/dni';
import { formatIban, ibanIsValid } from '../../domain/iban';
import { enabledChoices, paymentMethodsOf } from '../../domain/labels';
import { nextSequence } from '../../domain/numbering';
import type { FiscalData, Invoice, Numbering, PaymentMethod, Profile, SecuritySettings, Settings, Theme, WorkingDay } from '../../domain/types';
import { Icon, type IconName } from '../../Icon';
import { PageTitle } from '../../PageTitle';
import { actions, useData } from '../../store';
import { chooseTheme, useTheme } from '../../theme';
import { PasswordField } from '../acceso/PasswordField';
import { Button, Chip, Field, LinkButton, Segmented, Switch, useToast } from '../../ui';
import { Datos } from './Datos';
import { dayProblem, exampleNif, sortDays, weekdayNames } from './fields';
import { Group, MoneyField, SaveBar, SectionCard, SelectField, TextAreaField, UnitField, UnsavedGuard, useSettingsForm, useUnsaved, Warn } from './form';
import { lastIssued, numberingPreview, numberingProblem, numberingYear, otherSeries, withNext } from './numberingCheck';
import { billedOutsideProblem } from '../facturas/billing';
import { todayIso } from '../../format';
import { AppMovil } from './sections/App';
import { Clinica } from './sections/Clinica';
import { Cobros } from './sections/Cobros';
import { Plantilla } from './sections/Plantilla';
import { Recordatorios } from './sections/Recordatorios';
import { VerifactuSection } from './VerifactuSection';

const sections = [
  { id: 'perfil', label: 'Perfil', Body: Perfil },
  { id: 'facturacion', label: 'Facturación', Body: Facturacion },
  { id: 'plantilla', label: 'Plantilla de factura', Body: Plantilla },
  { id: 'cobros', label: 'Cobros y origen', Body: Cobros },
  { id: 'sesiones', label: 'Sesiones y horario', Body: Sesiones },
  { id: 'recordatorios', label: 'Recordatorios', Body: Recordatorios },
  { id: 'clinica', label: 'Clínica', Body: Clinica },
  { id: 'conexiones', label: 'Conexiones', Body: Conexiones },
  { id: 'verifactu', label: 'VeriFactu', Body: VerifactuSection },
  { id: 'apariencia', label: 'Apariencia', Body: Apariencia },
  { id: 'seguridad', label: 'Seguridad', Body: Seguridad },
  { id: 'app', label: 'App en el móvil', Body: AppMovil },
  { id: 'datos', label: 'Datos y copia', Body: Datos },
];

/** /ajustes/:section. Desktop: the section list beside the open section. Phone: the list, then the section alone. */
export function Ajustes() {
  const { section } = useParams();
  const unsaved = useUnsaved();
  const open = sections.find((s) => s.id === (section ?? 'perfil'));
  if (!open) return <Navigate to="/ajustes" replace />;
  return (
    <>
      <PageTitle title="Ajustes" />
      <UnsavedGuard />
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <nav aria-label="Secciones de ajustes" className={`md:w-60 md:shrink-0 ${section ? 'max-md:hidden' : ''}`}>
          <ul className="overflow-hidden rounded-card border border-line bg-surface shadow-card md:flex md:flex-col md:gap-1 md:overflow-visible md:border-0 md:bg-transparent md:shadow-none">
            {sections.map((s) => {
              const current = s.id === open.id;
              return (
                <li key={s.id} className="border-b border-line-soft last:border-b-0 md:border-0">
                  <Link
                    to={`/ajustes/${s.id}`}
                    aria-current={current ? 'page' : undefined}
                    className={`flex min-h-14 items-center gap-2 px-4 text-ink hover:bg-surface-2 md:min-h-11 md:rounded-control md:border md:px-3.5 ${
                      current ? 'md:border-line md:bg-surface md:font-semibold' : 'md:border-transparent md:text-ink-2 md:hover:text-ink'
                    }`}
                  >
                    <span className="flex-1">{s.label}</span>
                    {unsaved.includes(s.id) && (
                      <span className="flex items-center gap-1.5 text-xs text-warn-fg">
                        <span aria-hidden="true" className="size-2 rounded-full bg-warn-dot" />
                        <span className="sr-only md:not-sr-only">Sin guardar</span>
                      </span>
                    )}
                    <span className="text-muted md:hidden">
                      <Icon name="chevron" size={20} strokeWidth={2} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className={`flex min-w-0 flex-1 flex-col gap-3 ${section ? '' : 'max-md:hidden'}`}>
          <Link to="/ajustes" className="inline-flex min-h-11 items-center gap-1 self-start pr-2 text-sm font-semibold text-accent-ink md:hidden">
            <span className="rotate-180">
              <Icon name="chevron" size={18} strokeWidth={2} />
            </span>
            Ajustes
          </Link>
          <open.Body />
        </div>
      </div>
    </>
  );
}

function Perfil() {
  const f = useSettingsForm('perfil', ['profile']);
  const auth = useAuth();
  const { fiscal } = f.settings;
  const signInEmail = auth.phase === 'signedIn' ? (auth.user.email ?? '') : '';
  const profile = f.value.profile ?? { name: fiscal.name, email: fiscal.email || signInEmail, phone: fiscal.phone ?? '' };
  const set = (patch: Partial<Profile>) => f.set({ profile: { ...profile, ...patch } });
  return (
    <SectionCard id="perfil" title="Perfil">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="perfil-nombre" label="Nombre" autoComplete="name" value={profile.name} onChange={(e) => set({ name: e.target.value })} />
        <Field id="perfil-email" label="Email" type="email" autoComplete="email" value={profile.email} onChange={(e) => set({ email: e.target.value })} />
        <Field id="perfil-telefono" label="Teléfono" type="tel" autoComplete="tel" value={profile.phone} onChange={(e) => set({ phone: e.target.value })} />
      </div>
      <SaveBar dirty={f.dirty} onSave={() => f.save()} />
    </SectionCard>
  );
}

const numberOrNaN = (text: string) => (text.trim() === '' ? NaN : Number(text));

const yearFormat = (n: Numbering): 'none' | 'full' | 'short' => (!n.includeYear ? 'none' : n.shortYear ? 'short' : 'full');

function Facturacion() {
  const f = useSettingsForm('facturacion', ['fiscal', 'numbering', 'rectificationNumbering', 'defaultPayment', 'billedOutsideUntil']);
  const invoices = useData((d) => d.invoices);
  const { fiscal, numbering, rectificationNumbering } = f.value;
  // Both series as they are being edited, so each is checked against the other's new format.
  const editing = { ...f.settings, numbering, rectificationNumbering };
  const general = seriesState(numbering, f.settings.numbering, 'general', editing, invoices);
  const rectification = seriesState(rectificationNumbering, f.settings.rectificationNumbering, 'rectification', editing, invoices);
  const nifWrong = fiscal.taxId !== '' && !spanishDniIsValid(fiscal.taxId);
  const iban = fiscal.iban?.trim() ?? '';
  const ibanWrong = iban !== '' && !ibanIsValid(iban);
  const setFiscal = (patch: Partial<FiscalData>) => f.set({ fiscal: { ...fiscal, ...patch } });
  const billedOutside = f.value.billedOutsideUntil ?? '';
  const billedProblem = billedOutside ? billedOutsideProblem(billedOutside, invoices, todayIso()) : null;

  return (
    <SectionCard id="facturacion" title="Facturación">
      <Group title="Datos fiscales">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="fiscal-nombre" label="Nombre" value={fiscal.name} onChange={(e) => setFiscal({ name: e.target.value })} />
          <Field
            id="fiscal-nif"
            label="NIF"
            value={fiscal.taxId}
            onChange={(e) => setFiscal({ taxId: e.target.value.toUpperCase() })}
            hint={
              fiscal.taxId === exampleNif ? (
                <Chip tone="warn">ejemplo</Chip>
              ) : nifWrong ? (
                <Warn>Revisa el NIF</Warn>
              ) : undefined
            }
          />
          <TextAreaField id="fiscal-direccion" label="Dirección" value={fiscal.address} onChange={(address) => setFiscal({ address })} />
          <Field id="fiscal-telefono" label="Teléfono" type="tel" autoComplete="tel" value={fiscal.phone ?? ''} onChange={(e) => setFiscal({ phone: e.target.value })} />
          <Field id="fiscal-email" label="Email" type="email" autoComplete="email" value={fiscal.email ?? ''} onChange={(e) => setFiscal({ email: e.target.value })} />
          <Field id="fiscal-colegiada" label="Colegiada" value={fiscal.licence} onChange={(e) => setFiscal({ licence: e.target.value })} />
          <Field id="fiscal-profesion" label="Profesión" value={fiscal.profession ?? ''} onChange={(e) => setFiscal({ profession: e.target.value })} />
          <Field
            id="fiscal-iban"
            label="IBAN (para transferencias)"
            autoComplete="off"
            spellCheck={false}
            value={fiscal.iban ?? ''}
            onChange={(e) => setFiscal({ iban: e.target.value.toUpperCase() })}
            aria-invalid={ibanWrong}
            hint={ibanWrong && <Warn>Revisa el IBAN</Warn>}
          />
        </div>
      </Group>

      <Group title="Numeración">
        <SeriesFields id="num" nextLabel="Próxima factura:" state={general} onChange={(patch) => f.set({ numbering: { ...numbering, ...patch } })} />
      </Group>

      <Group title="Numeración de rectificativas">
        <p className="-mt-1 text-sm text-ink-2">Las facturas rectificativas llevan su propia serie, como pide la ley.</p>
        <SeriesFields
          id="rect-num"
          nextLabel="Próxima rectificativa:"
          state={rectification}
          onChange={(patch) => f.set({ rectificationNumbering: { ...rectificationNumbering, ...patch } })}
        />
      </Group>

      <Group title="Antes del panel">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="fact-fuera"
            label="Facturado fuera del panel hasta"
            type="month"
            value={billedOutside}
            max={todayIso().slice(0, 7)}
            onChange={(e) => f.set({ billedOutsideUntil: e.target.value || null })}
            hint={billedProblem ? <Warn>{billedProblem}</Warn> : <span className="text-[13px] text-muted">Las sesiones de ese mes y anteriores no se facturan aquí.</span>}
          />
        </div>
      </Group>

      <Group title="En cada factura">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id="fact-pago"
            label="Forma de pago por defecto"
            value={f.value.defaultPayment ?? 'transfer'}
            onChange={(v) => f.set({ defaultPayment: v as PaymentMethod })}
          >
            {enabledChoices(paymentMethodsOf(f.settings), f.value.defaultPayment ?? 'transfer').map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </SelectField>
        </div>
      </Group>

      <SaveBar
        dirty={f.dirty}
        blocked={general.problem !== null || rectification.problem !== null || ibanWrong || billedProblem !== null}
        onSave={() =>
          f.save({
            fiscal: {
              ...fiscal,
              address: fiscal.address.trim(),
              profession: fiscal.profession?.trim() || undefined,
              iban: iban ? formatIban(iban) : undefined,
              phone: fiscal.phone?.trim() || undefined,
              email: fiscal.email?.trim() || undefined,
            },
          })
        }
      />
    </SectionCard>
  );
}

interface SeriesState {
  numbering: Numbering;
  year: number;
  next: number;
  preview: ReturnType<typeof numberingPreview>;
  last: string | null;
  /** The series has issued invoices: only issuing moves it, so Siguiente follows the last one. */
  locked: boolean;
  problem: string | null;
}

/** One series being edited: the year it numbers in, its next number, its preview and what would stop it saving. */
function seriesState(
  draft: Numbering,
  saved: Numbering,
  series: Invoice['series'],
  editing: Pick<Settings, 'numbering' | 'rectificationNumbering' | 'clinic'>,
  invoices: Invoice[],
): SeriesState {
  const locked = invoices.some((i) => i.series === series);
  // Siguiente is hers to set only before the series' first invoice (her starting number); then it is where issuing left it.
  const numbering = locked ? { ...draft, last: saved.last } : draft;
  const year = numberingYear(saved, new Date());
  return {
    numbering,
    year,
    next: nextSequence(numbering, year),
    preview: numberingPreview(numbering, year),
    last: lastIssued(saved, invoices, series),
    locked,
    problem: numberingProblem(numbering, year, series, invoices, otherSeries(editing, series)),
  };
}

/** A series' format and next number, with the number it will print next beside them. */
function SeriesFields({ id, nextLabel, state, onChange }: { id: string; nextLabel: string; state: SeriesState; onChange: (patch: Partial<Numbering>) => void }) {
  const { numbering, year, next, preview, last, locked, problem } = state;
  return (
    <div className="flex flex-wrap gap-6">
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-2">
        <div className="grid grid-cols-3 gap-3">
          <Field id={`${id}-prefijo`} label="Prefijo" value={numbering.prefix} onChange={(e) => onChange({ prefix: e.target.value })} />
          <Field
            id={`${id}-digitos`}
            label="Dígitos"
            type="number"
            inputMode="numeric"
            min={1}
            value={Number.isNaN(numbering.digits) ? '' : numbering.digits}
            onChange={(e) => onChange({ digits: numberOrNaN(e.target.value) })}
          />
          <Field
            id={`${id}-siguiente`}
            label="Siguiente"
            type="number"
            inputMode="numeric"
            min={1}
            value={Number.isNaN(next) ? '' : next}
            disabled={locked}
            onChange={(e) => onChange({ last: withNext(numbering, numberOrNaN(e.target.value), year).last })}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span aria-hidden="true" className="text-ink">
            Año
          </span>
          <Segmented
            label="Año"
            value={yearFormat(numbering)}
            options={[
              { value: 'none', label: 'Sin año' },
              { value: 'full', label: String(year) },
              { value: 'short', label: String(year % 100).padStart(2, '0') },
            ]}
            onChange={(format) => onChange({ includeYear: format !== 'none', shortYear: format === 'short' || undefined })}
          />
        </div>
        {locked && <span className="text-[13px] text-muted">Siguiente sigue a la última emitida: solo cambia al emitir.</span>}
        <Switch id={`${id}-reinicio`} label="Empezar de 1 cada año" checked={numbering.yearlyReset} onChange={(yearlyReset) => onChange({ yearlyReset })} />
      </div>
      <div aria-live="polite" className="flex min-w-0 flex-[1_1_240px] flex-col justify-center gap-1 rounded-[14px] bg-surface-2 px-6 py-5">
        <span className="text-sm font-semibold text-ink-2">{nextLabel}</span>
        <span className="font-serif text-4xl font-medium break-all text-ink tabular-nums">{preview.next}</span>
        {last && <span className="text-[13px] text-muted tabular-nums">Última emitida: {last}</span>}
        {preview.january && <span className="text-[13px] text-muted tabular-nums">En enero: {preview.january}</span>}
        {problem && <Warn>{problem}</Warn>}
      </div>
    </div>
  );
}

/** Ranges a weekday starts with when she switches it on: those of the closest open day before it, else a morning. */
function rangesFor(weekday: number, days: WorkingDay[]): Pick<WorkingDay, 'start' | 'end'>[] {
  const open = [...new Set(days.map((d) => d.weekday))];
  const source = open.filter((d) => d < weekday).at(-1) ?? open[0];
  const ranges = days.filter((d) => d.weekday === source).map(({ start, end }) => ({ start, end }));
  return ranges.length ? ranges : [{ start: '10:00', end: '14:00' }];
}

function Sesiones() {
  const f = useSettingsForm('sesiones', ['prices', 'hours']);
  const { prices, hours } = f.value;
  const setDay = (weekday: number, ranges: Pick<WorkingDay, 'start' | 'end'>[]) =>
    f.set({ hours: { ...hours, days: [...hours.days.filter((d) => d.weekday !== weekday), ...ranges.map((r) => ({ weekday, ...r }))] } });
  const week = weekdayNames.map((name, i) => {
    const weekday = i + 1;
    const ranges = hours.days.filter((d) => d.weekday === weekday);
    return { name, weekday, ranges, problem: dayProblem(ranges) };
  });
  const minutesOk = Number.isInteger(hours.sessionMinutes) && hours.sessionMinutes > 0;
  // An informe's price is optional: empty, each informe takes the price she types.
  const blocked = Number.isNaN(prices.online) || Number.isNaN(prices.inPerson) || Number.isNaN(prices.report ?? 0) || !minutesOk || week.some((d) => d.problem);

  return (
    <SectionCard id="sesiones" title="Sesiones y horario">
      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyField id="ses-online" label="Precio online" cents={prices.online} onChange={(online) => f.set({ prices: { ...prices, online } })} />
        <MoneyField id="ses-presencial" label="Precio presencial" cents={prices.inPerson} onChange={(inPerson) => f.set({ prices: { ...prices, inPerson } })} />
        <MoneyField
          optional
          id="ses-informe"
          label="Precio informe"
          cents={prices.report ?? null}
          onChange={(report) => f.set({ prices: report === null ? { online: prices.online, inPerson: prices.inPerson } : { ...prices, report } })}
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
          onChange={(e) => f.set({ hours: { ...hours, sessionMinutes: numberOrNaN(e.target.value) } })}
          hint={!minutesOk && <Warn>Escribe los minutos</Warn>}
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
                  onChange={(on) => setDay(weekday, on ? rangesFor(weekday, hours.days) : [])}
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

      <SaveBar dirty={f.dirty} blocked={blocked} onSave={() => f.save({ hours: { ...hours, days: sortDays(hours.days) } })} />
    </SectionCard>
  );
}

function Conexiones() {
  const { available, google, notion } = useConnectors();
  const state = (status: ConnectorStatus | null) => <ConnectionState status={status} available={available} />;
  const rows: { icon: IconName | 'N'; name: string; state: ReactNode; to: string; action: string }[] = [
    { icon: 'calendar', name: 'Google Calendar', state: state(google), to: '/ajustes/conexiones/calendario', action: google ? 'Abrir' : 'Conectar' },
    { icon: 'N', name: 'Notion', state: state(notion), to: '/ajustes/conexiones/notion', action: notion ? 'Abrir' : 'Conectar' },
    { icon: 'calendar', name: 'Doctoralia', state: <Chip>Sin conexión directa</Chip>, to: '/ajustes/conexiones/calendario', action: 'Cómo apuntarlas' },
  ];
  return (
    <SectionCard id="conexiones" title="Conexiones">
      <ul className="-mt-2 flex flex-col">
        {rows.map((r) => (
          <li key={r.name} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-soft py-4">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-2 font-serif text-lg font-semibold text-ink-2">
              {r.icon === 'N' ? 'N' : <Icon name={r.icon} size={20} strokeWidth={1.8} />}
            </span>
            <span className="flex min-w-40 flex-1 flex-col gap-1">
              <span className="font-semibold text-ink">{r.name}</span>
              <span>{r.state}</span>
            </span>
            <LinkButton to={r.to} aria-label={`${r.action}: ${r.name}`}>
              {r.action}
            </LinkButton>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

const themes: { theme: Theme; icon: IconName; label: string; hint: string }[] = [
  { theme: 'auto', icon: 'device', label: 'Automático', hint: 'Como tu dispositivo' },
  { theme: 'dia', icon: 'sun', label: 'Día', hint: 'Siempre claro' },
  { theme: 'noche', icon: 'moon', label: 'Noche', hint: 'Siempre oscuro' },
];

function Apariencia() {
  const selected = useTheme();
  const toast = useToast();
  return (
    <SectionCard id="apariencia" title="Apariencia">
      <div role="group" aria-label="Tema" className="grid gap-3 sm:grid-cols-3">
        {themes.map(({ theme, icon, label, hint }) => (
          <button
            key={theme}
            type="button"
            aria-pressed={selected === theme}
            onClick={() => {
              if (theme === selected) return;
              const before = selected;
              chooseTheme(theme);
              toast(`Tema: ${label}`, () => chooseTheme(before));
            }}
            className={`flex min-h-16 items-center gap-3 rounded-card border-2 bg-surface px-4 py-3 text-left ${
              selected === theme ? 'border-accent-ink' : 'border-line hover:bg-surface-2'
            }`}
          >
            <Icon name={icon} size={22} strokeWidth={1.8} />
            <span className="flex flex-col">
              <span className="font-semibold text-ink">{label}</span>
              <span className="text-sm text-ink-2">{hint}</span>
            </span>
          </button>
        ))}
      </div>
    </SectionCard>
  );
}

const lockChoices: { minutes: number | null; label: string }[] = [
  { minutes: 5, label: '5 min sin uso' },
  { minutes: 15, label: '15 min sin uso' },
  { minutes: 30, label: '30 min sin uso' },
  { minutes: 60, label: '1 hora sin uso' },
  { minutes: null, label: 'Nunca' },
];

function Seguridad() {
  const f = useSettingsForm('seguridad', ['security']);
  const auth = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState<'email' | 'password' | 'google' | null>(null);
  const savedSecurity = f.settings.security;
  // Before she sets these: names shown, and the 15 minutes the design proposes.
  const security: SecuritySettings = f.value.security ?? { discreetByDefault: false, autoLockMinutes: 15 };
  const set = (patch: Partial<SecuritySettings>) => f.set({ security: { ...security, ...patch } });
  if (auth.phase !== 'signedIn') return null;
  const { user } = auth;
  const linked = googleLinked(user);
  const toggle = (form: 'email' | 'password' | 'google') => setOpen(open === form ? null : form);
  return (
    <SectionCard id="seguridad" title="Seguridad">
      <Group title="Acceso">
        <ul className="-mt-1 flex flex-col">
          <AccessRow label="Email" value={user.email ?? ''} hint={user.new_email ? `Pendiente de confirmar: ${user.new_email}` : undefined}>
            <Button aria-expanded={open === 'email'} onClick={() => toggle('email')}>
              Cambiar email
            </Button>
          </AccessRow>
          {open === 'email' && (
            <EmailForm
              onDone={(email) => {
                setOpen(null);
                toast(`Enlace enviado a ${user.email} y a ${email}`);
              }}
            />
          )}
          <AccessRow label="Contraseña" value="••••••••">
            <Button aria-expanded={open === 'password'} onClick={() => toggle('password')}>
              Cambiar contraseña
            </Button>
          </AccessRow>
          {open === 'password' && (
            <PasswordForm
              onDone={() => {
                setOpen(null);
                toast('Contraseña cambiada');
              }}
            />
          )}
          <AccessRow label="Google" value={<Chip tone={linked ? 'ok' : 'neutral'}>{linked ? 'Vinculado' : 'Sin vincular'}</Chip>}>
            {!linked && (
              <Button aria-expanded={open === 'google'} onClick={() => toggle('google')}>
                Vincular
              </Button>
            )}
          </AccessRow>
          {open === 'google' && !linked && <LinkGoogleForm />}
        </ul>
      </Group>
      <Switch
        id="seg-discreto"
        label={
          <span className="flex flex-col">
            <span>Modo discreto por defecto</span>
            <span className="text-sm text-muted">Nombres como iniciales</span>
          </span>
        }
        checked={security.discreetByDefault}
        onChange={(discreetByDefault) => set({ discreetByDefault })}
      />
      <div className="w-56">
        <SelectField
          id="seg-cierre"
          label="Cerrar sesión tras"
          value={String(security.autoLockMinutes)}
          onChange={(v) => set({ autoLockMinutes: v === 'null' ? null : Number(v) })}
        >
          {lockChoices.map((c) => (
            <option key={c.label} value={String(c.minutes)}>
              {c.label}
            </option>
          ))}
        </SelectField>
      </div>
      <SaveBar
        dirty={f.dirty}
        onSave={() => {
          if (security.discreetByDefault !== (savedSecurity?.discreetByDefault ?? false)) actions.setDiscreet(security.discreetByDefault);
          f.save({ security });
        }}
      />
    </SectionCard>
  );
}

function AccessRow({ label, value, hint, children }: { label: string; value: React.ReactNode; hint?: string; children?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft py-3 first:border-t-0">
      <span className="flex min-w-0 flex-col">
        <span className="text-sm text-ink-2">{label}</span>
        <span className="font-semibold break-all text-ink">{value}</span>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </span>
      {children}
    </li>
  );
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const problem = await changePassword(current, next);
    setSaving(false);
    if (problem) setError(problem);
    else onDone();
  }
  return (
    <li>
      <form onSubmit={submit} className="mb-3 flex flex-col gap-4 rounded-control bg-surface-2 p-4 sm:max-w-md">
        <PasswordField id="seg-actual" label="Contraseña actual" autoComplete="current-password" value={current} onChange={setCurrent} />
        <PasswordField id="seg-nueva" label="Contraseña nueva" autoComplete="new-password" value={next} onChange={setNext} minLength={8} />
        {error && <Warn>{error}</Warn>}
        <Button type="submit" disabled={saving} className="self-start">
          {saving ? 'Guardando…' : 'Guardar contraseña'}
        </Button>
      </form>
    </li>
  );
}

/** Her password before linking Google (auth/linkGoogle): a linked account is a lasting way in. */
function LinkGoogleForm() {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    // On success the browser leaves for Google; anything else comes back as her message.
    const problem = await linkGoogle(password);
    setBusy(false);
    if (problem) setError(problem);
  }
  return (
    <li>
      <form onSubmit={submit} className="mb-3 flex flex-col gap-4 rounded-control bg-surface-2 p-4 sm:max-w-md">
        <PasswordField id="seg-google-clave" label="Tu contraseña, para vincular Google" autoComplete="current-password" value={password} onChange={setPassword} />
        {error && <Warn>{error}</Warn>}
        <Button type="submit" disabled={busy || !password} className="self-start">
          {busy ? 'Comprobando…' : 'Vincular con Google'}
        </Button>
      </form>
    </li>
  );
}

function EmailForm({ onDone }: { onDone: (email: string) => void }) {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setError(null);
    const problem = await changeEmail(email);
    setSending(false);
    if (problem) setError(problem);
    else onDone(email.trim());
  }
  return (
    <li>
      <form onSubmit={submit} className="mb-3 flex flex-col gap-4 rounded-control bg-surface-2 p-4 sm:max-w-md">
        <Field id="seg-email" label="Email nuevo" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        {error && <Warn>{error}</Warn>}
        <Button type="submit" disabled={sending} className="self-start">
          {sending ? 'Enviando…' : 'Enviar enlace'}
        </Button>
      </form>
    </li>
  );
}
