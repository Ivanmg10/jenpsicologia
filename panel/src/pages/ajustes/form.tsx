import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Link, useBeforeUnload, useBlocker } from 'react-router';
import type { Settings } from '../../domain/types';
import { Icon } from '../../Icon';
import { actions, getData, useData } from '../../store';
import { Button, useToast } from '../../ui';
import { centsToInput, parseEuros, parsePercent, percentToInput, priceProblem, sameValue } from './fields';

// Ajustes forms edit a draft of their part of the settings until Guardar. Drafts live outside the components, so a
// half-edited section survives switching sections (and the phone's list and back); leaving Ajustes asks first.

type Key = keyof Settings;
/** A form's part of the settings as Guardar writes it (trimmed, sorted, with the defaults it shows filled in). */
type Prepare<K extends Key> = (value: Pick<Settings, K>, settings: Settings) => Pick<Settings, K>;
export interface Draft {
  keys: Key[];
  value: Partial<Settings>;
  prepare: (value: Partial<Settings>, settings: Settings) => Partial<Settings>;
}

let drafts: Record<string, Draft> = {};
const listeners = new Set<() => void>();
function setDrafts(next: Record<string, Draft>): void {
  drafts = next;
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const useDrafts = () => useSyncExternalStore(subscribe, () => drafts, () => drafts);

export const clearDrafts = (): void => setDrafts({});
const dropDraft = (id: string) => setDrafts(Object.fromEntries(Object.entries(drafts).filter(([key]) => key !== id)));

const pick = <K extends Key>(settings: Settings, keys: K[]): Pick<Settings, K> => Object.fromEntries(keys.map((key) => [key, settings[key]])) as Pick<Settings, K>;
const asIs = <K extends Key>(value: Pick<Settings, K>): Pick<Settings, K> => value;

/** Whether Guardar would change anything: the draft and the saved values compared as Guardar writes them. */
export const isDirty = (draft: Draft, settings: Settings): boolean =>
  !sameValue(draft.prepare(draft.value, settings), draft.prepare(pick(settings, draft.keys), settings));

/** Ids of the forms with changes not saved yet. */
export function useUnsaved(): string[] {
  const all = useDrafts();
  const settings = useData((d) => d.settings);
  return Object.entries(all)
    .filter(([, draft]) => isDirty(draft, settings))
    .map(([id]) => id);
}

/**
 * One settings form: its current value (draft or saved), a setter, and Guardar with a "Guardado · Deshacer" toast.
 * `prepare` is what Guardar writes from the form's value; dirty compares through it, so a value set back to what is
 * saved (an emptied field, a day switched off and on again) is not a change.
 */
export function useSettingsForm<K extends Key>(id: string, keys: K[], prepare: Prepare<K> = asIs) {
  const settings = useData((d) => d.settings);
  const draft = useDrafts()[id];
  const toast = useToast();
  const saved = pick(settings, keys);
  return {
    settings,
    value: (draft?.value ?? saved) as Pick<Settings, K>,
    dirty: draft !== undefined && isDirty(draft, settings),
    set(patch: Partial<Pick<Settings, K>>): void {
      // Read the latest draft, not the render's, so two changes in one event both land.
      const current = drafts[id]?.value ?? pick(getData().settings, keys);
      setDrafts({ ...drafts, [id]: { keys, value: { ...current, ...patch }, prepare: (value, latest) => prepare(value as Pick<Settings, K>, latest) } });
    },
    save(): void {
      const latest = getData().settings;
      const before = pick(latest, keys);
      actions.saveSettings(prepare((drafts[id]?.value ?? before) as Pick<Settings, K>, latest));
      dropDraft(id);
      toast('Guardado', () => actions.saveSettings(before));
    },
  };
}

/** Asks before leaving Ajustes with changes not saved (inside Ajustes they are kept). */
export function UnsavedGuard() {
  const unsaved = useUnsaved().length > 0;
  const blocker = useBlocker(({ nextLocation }) => unsaved && !nextLocation.pathname.startsWith('/ajustes'));
  useBeforeUnload(
    useCallback(
      (event: BeforeUnloadEvent) => {
        if (unsaved) event.preventDefault();
      },
      [unsaved],
    ),
  );
  // Esc is Seguir editando, as it closes every other dialog without losing what she typed.
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    const { reset } = blocker;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && reset();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [blocker]);
  if (blocker.state !== 'blocked') return null;
  return (
    <div className="fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 sm:bottom-6">
      <div role="alertdialog" aria-labelledby="unsaved-title" className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-surface p-4 shadow-lg">
        <span id="unsaved-title" className="font-semibold text-ink">
          Cambios sin guardar
        </span>
        <Button autoFocus onClick={() => blocker.reset()}>
          Seguir editando
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            clearDrafts();
            blocker.proceed();
          }}
        >
          Descartar y salir
        </Button>
      </div>
    </div>
  );
}

export function SectionCard({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`h-${id}`} className="flex flex-col gap-6 rounded-card border border-line bg-surface px-[clamp(18px,3vw,32px)] py-6 shadow-card">
      <h2 id={`h-${id}`} className="font-serif text-[22px] leading-tight font-medium text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3.5">
      <h3 className="text-[13px] font-semibold tracking-[.08em] text-muted uppercase">{title}</h3>
      {children}
    </div>
  );
}

/** The one primary action of a form: enabled when something changed and nothing blocks it. */
export function SaveBar({ dirty, blocked = false, onSave }: { dirty: boolean; blocked?: boolean; onSave: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-line-soft pt-5">
      <Button variant="primary" disabled={!dirty || blocked} onClick={onSave}>
        Guardar
      </Button>
      {dirty && <span className="text-sm text-muted">Sin guardar</span>}
    </div>
  );
}

/** A short warning under a field or beside a preview. */
export function Warn({ children }: { children: ReactNode }) {
  return (
    <span role="alert" className="self-start rounded-lg bg-warn-bg px-2.5 py-1 text-[13px] font-semibold text-warn-fg">
      {children}
    </span>
  );
}

const control = 'min-h-11 w-full min-w-0 rounded-control border border-field bg-surface px-3 text-ink';

export function SelectField({ id, label, value, onChange, children }: { id: string; label: ReactNode; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="text-sm text-ink-2">{label}</span>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={control}>
        {children}
      </select>
    </label>
  );
}

export function TextAreaField({ id, label, value, onChange, rows = 2 }: { id: string; label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="text-sm text-ink-2">{label}</span>
      <textarea id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} className={`${control} py-2.5`} />
    </label>
  );
}

/** A number with its unit after it (€, min). */
export function UnitField({ id, label, unit, hint, ...input }: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; unit: string; hint?: ReactNode }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="text-sm text-ink-2">{label}</span>
      <span className="flex items-center gap-2">
        <input id={id} className={`${control} tabular-nums`} {...input} />
        <span aria-hidden="true" className="text-ink-2">
          {unit}
        </span>
      </span>
      {hint}
    </label>
  );
}

type Amount<Optional extends boolean> = Optional extends true ? number | null : number;
interface TypedFieldProps<Optional extends boolean> {
  id: string;
  label: string;
  /** May be left empty: empty reads null, and only text that is not a value warns. */
  optional?: Optional;
  value: Amount<Optional>;
  onChange: (value: Amount<Optional>) => void;
  hint?: ReactNode;
}

/**
 * A field typed as text and kept as a number: NaN while the text is not a value `problem` accepts (it says why), null
 * while an optional one is empty.
 */
function TypedField<Optional extends boolean>({
  id,
  label,
  unit,
  parse,
  show,
  problem,
  optional,
  value,
  onChange,
  hint,
}: TypedFieldProps<Optional> & { unit: string; parse: (text: string) => number; show: (value: number) => string; problem: (text: string) => string | null }) {
  const problemIn = (text: string) => (optional && text.trim() === '' ? null : problem(text));
  const read = (text: string) => (optional && text.trim() === '' ? null : problemIn(text) ? NaN : parse(text)) as Amount<Optional>;
  const [text, setText] = useState(() => (value === null ? '' : show(value)));
  // Follow changes made elsewhere (Deshacer, a restored copy) without rewriting what she is typing.
  useEffect(() => {
    if (!sameValue(read(text), value)) setText(value === null ? '' : show(value));
  }, [value]);
  // An empty field she has not been to yet is not a mistake: it warns once she leaves it, or as soon as she types.
  const [visited, setVisited] = useState(false);
  const warning = visited || text.trim() !== '' ? problemIn(text) : null;
  const invalid = warning !== null;
  return (
    <UnitField
      id={id}
      label={label}
      unit={unit}
      inputMode="decimal"
      value={text}
      aria-invalid={invalid}
      onChange={(e) => {
        setText(e.target.value);
        onChange(read(e.target.value));
      }}
      onBlur={() => setVisited(true)}
      hint={invalid ? <Warn>{warning}</Warn> : hint}
    />
  );
}

/** A euro amount in cents, typed the Spanish way ("45,50"). */
export function MoneyField<Optional extends boolean = false>({ cents, ...props }: Omit<TypedFieldProps<Optional>, 'value'> & { cents: Amount<Optional> }) {
  return <TypedField {...props} value={cents} unit="€" parse={parseEuros} show={centsToInput} problem={priceProblem} />;
}

/** A percentage typed the Spanish way ("15", "62,5"). */
export function PercentField<Optional extends boolean = false>(props: TypedFieldProps<Optional>) {
  return <TypedField {...props} unit="%" parse={parsePercent} show={percentToInput} problem={(text) => (Number.isNaN(parsePercent(text)) ? 'Escribe un porcentaje' : null)} />;
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex min-h-11 items-center gap-1 self-start rounded-control pr-2 text-sm font-semibold text-accent-ink">
      <span className="rotate-180">
        <Icon name="chevron" size={18} strokeWidth={2} />
      </span>
      {children}
    </Link>
  );
}
