import { useId } from 'react';
import { Link } from 'react-router';
import type { Invoice } from '../../domain/types';
import { Icon } from '../../Icon';

const rectifyPath = (invoice: Pick<Invoice, 'number'>) => `/facturas/${encodeURIComponent(invoice.number)}/rectificar`;
const iconButton = 'inline-grid size-11 place-items-center rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-50';

/**
 * An issued invoice's actions in any list: its PDF, and Rectificar unless a later invoice already replaced it. From sm up
 * Rectificar sits beside the PDF; on a phone it is in the row's menu (Más acciones), so every list offers it the same way.
 */
/** `busy`: the key of the download being prepared (the invoice's number for its PDF), if any. */
export function InvoiceActions({ invoice, replaced, busy, onDownload }: { invoice: Invoice; replaced: boolean; busy: string | null; onDownload: () => void }) {
  const menu = useId();
  return (
    <span className="inline-flex items-center justify-end">
      {!replaced && (
        <Link
          to={rectifyPath(invoice)}
          aria-label={`Rectificar ${invoice.number}`}
          className="hidden min-h-11 items-center rounded-control px-2.5 text-sm font-semibold text-ink-2 hover:bg-surface-2 hover:text-ink sm:inline-flex"
        >
          Rectificar
        </Link>
      )}
      <button type="button" onClick={onDownload} disabled={busy !== null} aria-label={`Descargar ${invoice.number}`} title="Descargar PDF" className={iconButton}>
        {busy === invoice.number ? <span className="text-xs">…</span> : <Icon name="download" />}
      </button>
      {!replaced && (
        <>
          <button type="button" popoverTarget={menu} aria-label={`Más acciones: ${invoice.number}`} className={`${iconButton} sm:hidden`}>
            <Icon name="ellipsis" />
          </button>
          <div
            id={menu}
            popover="auto"
            className="fixed inset-x-4 top-auto bottom-[calc(96px+env(safe-area-inset-bottom))] m-0 w-auto rounded-card border border-line bg-surface p-2 text-left text-ink shadow-lg"
          >
            <p className="px-3 pt-2 pb-1 text-sm text-muted tabular-nums">Factura {invoice.number}</p>
            <Link to={rectifyPath(invoice)} className="flex min-h-12 items-center rounded-lg px-3 font-semibold hover:bg-surface-2">
              Rectificar
            </Link>
          </div>
        </>
      )}
    </span>
  );
}
