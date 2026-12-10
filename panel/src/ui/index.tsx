import { createContext, useCallback, useContext, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';

// Shared building blocks so every screen looks like one product. Colors come only from the theme tokens.

type Variant = 'primary' | 'ghost' | 'outline';
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover font-semibold',
  outline: 'border border-field text-ink hover:bg-surface-2',
  ghost: 'text-ink-2 hover:bg-surface-2 hover:text-ink',
};
const base = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 disabled:opacity-50 disabled:pointer-events-none';

export function Button({ variant = 'outline', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" className={`${base} ${variants[variant]} ${className}`} {...props} />;
}

export function LinkButton({ variant = 'outline', className = '', ...props }: LinkProps & { variant?: Variant }) {
  return <Link className={`${base} ${variants[variant]} ${className}`} {...props} />;
}

export type Tone = 'ok' | 'warn' | 'miss' | 'online' | 'place' | 'neutral';
const tones: Record<Tone, string> = {
  ok: 'bg-ok-bg text-ok-fg',
  warn: 'bg-warn-bg text-warn-fg',
  miss: 'bg-miss-bg text-miss-fg',
  online: 'bg-online-bg text-online-fg',
  place: 'bg-place-bg text-place-fg',
  neutral: 'bg-surface-2 text-ink-2',
};

export function Chip({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

export function Card({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-card border border-line bg-surface ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-6 pt-5 pb-3">
          {title && <h2 className="font-serif text-[22px] font-medium text-ink">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** Two to four choices in a pill, one selected. */
export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex gap-0.5 rounded-full border border-line bg-page p-[3px]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 rounded-full px-4 text-sm sm:min-h-9 ${o.value === value ? 'bg-surface font-semibold text-ink shadow-[var(--shadow)]' : 'text-ink-2 hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ id, label, checked, onChange }: { id: string; label: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span>{label}</span>
      <button id={id} type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-field'}`}>
        <span className={`absolute top-1 size-5 rounded-full bg-surface transition-[left] ${checked ? 'left-6' : 'left-1'}`} />
      </button>
    </label>
  );
}

export function Field({ id, label, hint, ...input }: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; hint?: ReactNode }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="text-sm text-ink-2">{label}</span>
      <input
        id={id}
        className="min-h-11 rounded-control border border-field bg-surface px-3 text-ink placeholder:text-muted disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-ink-2"
        {...input}
      />
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

interface Toast { id: number; text: string; undo?: () => void }
const ToastContext = createContext<(text: string, undo?: () => void, done?: () => void) => void>(() => {});

/** Wrap the app once; screens call useToast()('Cobrado', undoFn, doneFn): done runs when the toast goes without Deshacer. */
export function Toaster({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);
  const undone = useRef(new Set<number>());
  const show = useCallback((text: string, undo?: () => void, done?: () => void) => {
    const id = ++next.current;
    setToasts((t) => [...t.slice(-2), { id, text, undo }]);
    // Long enough to read and reach Deshacer; a toast carries no state of its own.
    setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id));
      if (!undone.current.delete(id)) done?.();
    }, 6000);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 sm:bottom-6">
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto flex max-w-full items-center gap-4 rounded-control bg-invert-bg px-4 py-3 text-sm text-invert-fg shadow-lg sm:max-w-xl">
            {/* A long name or a pasted link wraps: Deshacer always stays on screen. */}
            <span className="min-w-0 break-words [overflow-wrap:anywhere]">{t.text}</span>
            {t.undo && (
              <button type="button" className="shrink-0 font-semibold underline" onClick={() => { undone.current.add(t.id); t.undo?.(); setToasts((x) => x.filter((y) => y.id !== t.id)); }}>
                Deshacer
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
