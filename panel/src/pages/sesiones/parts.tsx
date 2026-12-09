import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { choiceLabel, directOrigin, enabledChoices, modalityLabel, originOf, originsOf, paymentMethodsOf } from '../../domain/labels';
import { isReport } from '../../domain/sessions';
import type { Choice, Modality, Patient, Session } from '../../domain/types';
import { displayName, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { useData } from '../../store';
import { Chip } from '../../ui';
import { FIRST_YEAR, isShownDay, isShownMonth, LAST_YEAR, sessionState, type SessionState } from './schedule';

// Pieces shared by Hoy, Sesiones and Pacientes. Colors only through theme classes.

/** Pill choices (filters, views, form options): the selected one inverted; 44 px tall on a phone. */
export function Choices<T extends string>({ label, options, value, onChange, disabled }: { label: string; options: { value: T; label: ReactNode }[]; value: T | null; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm sm:min-h-9 ${
            o.value === value ? 'border-invert-bg bg-invert-bg font-semibold text-invert-fg' : 'border-field bg-surface text-ink hover:bg-surface-2'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const ModalityChip = ({ modality }: { modality: Modality }) => <Chip tone={modality === 'online' ? 'online' : 'place'}>{modalityLabel[modality]}</Chip>;

/** An informe, where a session shows its modality. */
export const ReportChip = () => <Chip>Informe</Chip>;

/** A session's modality, or "Informe" for an informe (whose modality is never shown). */
export const KindChip = ({ session }: { session: Pick<Session, 'kind' | 'modality'> }) =>
  isReport(session) ? <ReportChip /> : <ModalityChip modality={session.modality} />;

/** A session's time in a list: "Sin hora" for one imported without it; an informe has none, so a dash. */
export function TimeText({ session }: { session: Pick<Session, 'kind' | 'time'> }) {
  if (isReport(session)) return <span className="text-muted">-</span>;
  return session.time ? <>{session.time}</> : <span className="text-xs font-normal whitespace-nowrap text-ink-2">Sin hora</span>;
}

/** One of her lists (Settings.paymentMethods or origins): every entry, its labels, and what a form offers. */
export interface ChoiceList {
  all: readonly Choice[];
  label: (id: string) => string;
  /** Enabled entries in her order, plus `keep` when a record already has it and it is now switched off. */
  offer: (keep?: string | null) => Choice[];
}

const choiceList = (all: readonly Choice[]): ChoiceList => ({ all, label: (id) => choiceLabel(all, id), offer: (keep) => enabledChoices(all, keep) });

export function usePaymentMethods(): ChoiceList {
  const list = useData((d) => d.settings.paymentMethods);
  return useMemo(() => choiceList(paymentMethodsOf({ paymentMethods: list })), [list]);
}

export function useOrigins(): ChoiceList {
  const list = useData((d) => d.settings.origins);
  return useMemo(() => choiceList(originsOf({ origins: list })), [list]);
}

/** How the session was booked, shown only when it was not directly (Doctoralia, Top Doctors…). */
export function OriginChip({ session }: { session: Pick<Session, 'origin'> }) {
  const origins = useOrigins();
  const origin = originOf(session);
  if (origin === directOrigin) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-px text-xs font-semibold text-ink-2">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-info-dot" />
      {origins.label(origin)}
    </span>
  );
}

/** How a session reads in one chip. */
export function StateChip({ session }: { session: Session }) {
  const methods = usePaymentMethods();
  const state = sessionState(session);
  // A no-show she charges still reads as one, beside how it stands in money.
  if (session.status === 'noShow' && session.noShowBillable)
    return (
      <span className="inline-flex min-w-0 flex-wrap justify-end gap-1">
        <Chip tone="miss">No acude</Chip>
        {state === 'paid' ? <Chip tone="ok">{methods.label(session.payment!)}</Chip> : <Chip tone="warn">Por cobrar</Chip>}
      </span>
    );
  if (state === 'paid')
    return (
      <Chip tone="ok">
        <Icon name="check" size={12} />
        {methods.label(session.payment!)}
      </Chip>
    );
  if (state === 'unpaid') return <Chip tone="warn">Por cobrar</Chip>;
  if (state === 'noShow') return <Chip tone="miss">No acude</Chip>;
  return <Chip>{session.date < todayIso() ? 'Sin marcar' : 'Próxima'}</Chip>;
}

/** Block colors in agendas and the week grid. */
export const blockTone: Record<SessionState, string> = {
  paid: 'bg-ok-bg border-ok-bg',
  unpaid: 'bg-warn-bg border-warn-dot',
  upcoming: 'bg-surface border-field',
  noShow: 'bg-miss-bg border-miss-bg',
};

export function usePatientMap(): Map<string, Patient> {
  const patients = useData((d) => d.patients);
  return useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients]);
}

export const nameOf = (patients: Map<string, Patient>, id: string, discreet: boolean): string => {
  const patient = patients.get(id);
  return patient ? displayName(patient, discreet) : 'Paciente borrado';
};

/** The current time, refreshed every minute (the now-line and "today" move on their own). */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/**
 * A modal that is a bottom sheet on a phone and a centred card (or, with `side`, a right-hand panel) from 640 px.
 * Mount it to open it; Esc, the backdrop and `onClose` unmount it in the parent.
 */
export function Sheet({ labelledBy, onClose, side = false, children }: { labelledBy: string; onClose: () => void; side?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      // Start on the sheet itself, not on its first link or button.
      dialog.focus();
    }
  }, []);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className={`m-0 mt-auto max-h-[92dvh] outline-none w-full max-w-none overflow-y-auto rounded-t-[22px] bg-surface p-0 text-ink backdrop:bg-black/50 ${
        side ? 'sm:mr-0 sm:ml-auto sm:h-dvh sm:max-h-none sm:w-[460px] sm:rounded-none sm:border-l sm:border-line' : 'sm:m-auto sm:w-[480px] sm:rounded-card'
      }`}
    >
      <div className="flex flex-col gap-4 px-4 pt-2.5 pb-[calc(24px+env(safe-area-inset-bottom))] sm:p-6">
        <span aria-hidden="true" className="h-1 w-10 self-center rounded-full bg-field sm:hidden" />
        {children}
      </div>
    </dialog>
  );
}

export function SheetHeader({ id, title, subtitle, onClose }: { id: string; title: ReactNode; subtitle?: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 id={id} className="font-serif text-[22px] leading-tight font-medium">
          {title}
        </h2>
        {subtitle && <span className="text-sm text-ink-2">{subtitle}</span>}
      </div>
      <button type="button" onClick={onClose} aria-label="Cerrar" className="grid size-11 flex-none place-items-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink">
        <Icon name="x" size={20} />
      </button>
    </div>
  );
}

/**
 * Jumps to the month or the day she picks, as the arrows would (a month field, or a day whose week opens). Left
 * uncontrolled, so a browser that shows a plain text box still lets her type a whole value; it follows the page (the
 * arrows, Hoy) while she is not in it, and keeps the keyboard focus across jumps.
 */
export function JumpTo({ kind, value, onJump }: { kind: 'month' | 'date'; value: string; onJump: (value: string) => void }) {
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
      // Cleared or left half typed, it shows the page's value again.
      onBlur={(e) => {
        e.target.value = value;
      }}
      className="min-h-11 w-auto min-w-0 rounded-control border border-field bg-surface px-2 text-sm text-ink tabular-nums sm:min-h-9"
    />
  );
}

/** An arrow's step to `target`, or null (the arrow off) when the calendar cannot open it. */
export const stepTo = <T extends string>(valid: (value: string | null) => value is T, target: string, go: (value: T) => void): (() => void) | null =>
  valid(target) ? () => go(target) : null;

/** Arrows either side of what they step through; one with nothing to step to (null: past the calendar's years) is off. */
export function Stepper({ label, prev, next, children }: { label: [string, string]; prev: (() => void) | null; next: (() => void) | null; children: ReactNode }) {
  const arrow = 'grid size-11 place-items-center rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink disabled:pointer-events-none disabled:opacity-50 sm:size-9';
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-label={label[0]} disabled={!prev} onClick={prev ?? undefined} className={arrow}>
        <Icon name="back" />
      </button>
      {children}
      <button type="button" aria-label={label[1]} disabled={!next} onClick={next ?? undefined} className={arrow}>
        <Icon name="chevron" />
      </button>
    </div>
  );
}

/**
 * The year a page shows, kept in the URL ("anio") as the month pickers keep theirs: one of `years` (yearsOf), else this
 * one, so a stale or mistyped link opens this year.
 */
export function useYear(years: string[]): [year: string, setYear: (year: string) => void] {
  const [params, setParams] = useSearchParams();
  const asked = params.get('anio');
  const setYear = (year: string) => {
    const next = new URLSearchParams(params);
    next.set('anio', year);
    setParams(next, { replace: true });
  };
  return [asked && years.includes(asked) ? asked : todayIso().slice(0, 4), setYear];
}

/** One of `years`, newest first, in the size of the heading it sits in. */
export function YearPicker({ years, value, onChange }: { years: string[]; value: string; onChange: (year: string) => void }) {
  return (
    <select
      aria-label="Año"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-11 rounded-control border border-field bg-surface px-2 font-serif text-[22px] font-medium text-ink tabular-nums sm:min-h-9"
    >
      {years.map((y) => (
        <option key={y} value={y}>
          {y}
        </option>
      ))}
    </select>
  );
}

export const inputClass = 'min-h-11 w-full rounded-control border border-field bg-surface px-3 text-ink placeholder:text-muted';

/** A labelled select in the Field style. */
export function SelectField({ id, label, value, onChange, children }: { id: string; label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="text-sm text-ink-2">{label}</span>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        {children}
      </select>
    </label>
  );
}

/** A price input with the euro sign after it. */
export function EurosField({ id, label, value, onChange, onBlur, error, disabled }: { id: string; label: string; value: string; onChange: (v: string) => void; onBlur?: () => void; error?: string; disabled?: boolean }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="text-sm text-ink-2">{label}</span>
      <span className="relative">
        <input id={id} inputMode="decimal" disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} aria-invalid={!!error} className={`${inputClass} pr-8 tabular-nums`} />
        <span aria-hidden="true" className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-2">
          €
        </span>
      </span>
      {error && <span className="text-xs font-semibold text-miss-fg">{error}</span>}
    </label>
  );
}

