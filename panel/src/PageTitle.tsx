import type { ReactNode } from 'react';
import { actions, useData } from './store';

/**
 * The title row every screen starts with: title, optional actions and the discreet-mode eye. On a phone the eye stays on
 * the title's line (a long title wraps inside its own box) and the actions take the next line; wider, actions sit before the eye.
 */
export function PageTitle({ title, children, showDiscreet = true }: { title: ReactNode; children?: ReactNode; showDiscreet?: boolean }) {
  const discreet = useData((d) => d.ui.discreet);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <h1 className="order-1 min-w-0 flex-1 font-serif text-[28px] leading-tight font-medium text-ink">{title}</h1>
      {children && <div className="order-3 flex w-full flex-wrap items-center gap-3 sm:order-2 sm:w-auto">{children}</div>}
      {showDiscreet && (
        <button
          type="button"
          aria-pressed={discreet}
          aria-label={discreet ? 'Mostrar nombres' : 'Modo discreto: ocultar nombres'}
          title="Modo discreto"
          onClick={() => actions.setDiscreet(!discreet)}
          className="order-2 grid size-11 flex-none place-items-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink sm:order-3 sm:size-10"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {discreet ? (
              <path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-2.7 3.6M6.6 6.6A17 17 0 0 0 2.5 12S6 19 12 19a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" />
            ) : (
              <>
                <path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" />
                <circle cx="12" cy="12" r="3" />
              </>
            )}
          </svg>
        </button>
      )}
    </div>
  );
}
