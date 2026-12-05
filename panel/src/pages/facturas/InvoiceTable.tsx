import { amountDue } from '../../domain/clinic';
import { correctionOf, standingInvoices } from '../../domain/rectify';
import type { Invoice, Patient, Session } from '../../domain/types';
import { dateShort, displayName, euros } from '../../format';
import { invoicePayment } from '../../documents/payment';
import { Icon } from '../../Icon';
import { Chip } from '../../ui';
import { invoiceCountText, lineCounts } from './billing';
import { InvoiceActions } from './InvoiceActions';

export interface InvoiceTableProps {
  invoices: Invoice[];
  patients: ReadonlyMap<string, Patient>;
  sessions: ReadonlyMap<string, Session>;
  discreet: boolean;
  busy: string | null;
  onDownload: (invoice: Invoice) => void;
  /** Every issued invoice, to know which of these a later one corrected. */
  all: Invoice[];
}


/**
 * Issued invoices with their payment state, a PDF and Rectificar each (InvoiceActions); on a phone the number and date
 * move under the name. A corrected invoice stays listed, marked, and only the one that replaced it counts in the totals.
 */
export function InvoiceTable({ invoices, patients, sessions, discreet, busy, onDownload, all }: InvoiceTableProps) {
  // Sessions only: an invoice's informes are not counted as sessions.
  const sessionCount = (invoice: Invoice) => lineCounts(invoice.lines, sessions).count;
  const standing = standingInvoices(all).filter((i) => invoices.includes(i));
  const cents = standing.reduce((sum, invoice) => sum + invoice.totalCents, 0);
  const count = standing.reduce((sum, invoice) => sum + sessionCount(invoice), 0);
  const name = (n: string) => displayName({ name: n }, discreet);
  // Every row the table shows; the totals beside it are the standing ones'.
  const shown = invoiceCountText(invoices, all);
  return (
    <table className="w-full border-collapse tabular-nums">
      <thead>
        <tr className="border-t border-line-soft text-left text-[13px] font-semibold text-ink-2">
          <th scope="col" className="hidden py-2.5 pr-3 pl-5 sm:table-cell">Nº</th>
          <th scope="col" className="hidden px-3 py-2.5 sm:table-cell">Fecha</th>
          <th scope="col" className="py-2.5 pr-3 pl-5 sm:pl-3">Paciente</th>
          <th scope="col" className="hidden px-3 py-2.5 text-right sm:table-cell">Sesiones</th>
          <th scope="col" className="px-3 py-2.5 text-right">Importe</th>
          <th scope="col" className="hidden px-3 py-2.5 md:table-cell">Cobro</th>
          <th scope="col" className="pr-5"><span className="sr-only">PDF</span></th>
        </tr>
      </thead>
      <tbody>
        {invoices.map((invoice) => {
          const patient = invoice.patientId ? patients.get(invoice.patientId) : undefined;
          const shown = patient?.name ?? invoice.billTo.name;
          const { paid } = invoicePayment(invoice, sessions);
          const replacedBy = correctionOf(all, invoice);
          const cobro = paid === null ? null : paid ? <Chip tone="ok"><Icon name="check" size={14} />Cobrada</Chip> : <Chip tone="warn">Pendiente</Chip>;
          return (
            <tr key={invoice.number} className="border-t border-line-soft">
              <td className="hidden py-2 pr-3 pl-5 font-semibold whitespace-nowrap sm:table-cell">{invoice.number}</td>
              <td className="hidden px-3 py-2 text-ink-2 sm:table-cell">{dateShort(invoice.date)}</td>
              <td className="py-2 pr-3 pl-5 sm:pl-3">
                <span className="flex flex-col leading-snug">
                  <span className="text-[13px] text-ink-2 sm:hidden">{invoice.number} · {dateShort(invoice.date)}</span>
                  <span>{name(shown)}</span>
                  {invoice.kind === 'clinic' && <span className="text-[13px] text-ink-2">Clínica</span>}
                  {invoice.billTo.name !== shown && <span className="text-[13px] text-ink-2">A nombre de {name(invoice.billTo.name)}</span>}
                  {invoice.corrects && <span className="text-[13px] text-ink-2">Rectifica la {invoice.corrects}</span>}
                  {replacedBy && <span className="text-[13px] text-muted">Rectificada por la {replacedBy.number}</span>}
                </span>
              </td>
              <td className="hidden px-3 py-2 text-right sm:table-cell">{sessionCount(invoice)}</td>
              <td className="px-3 py-2 text-right font-semibold">
                <span className="flex flex-col items-end gap-1">
                  {euros(invoice.totalCents)}
                  {invoice.retention && <span className="text-[13px] font-normal text-ink-2">a pagar {euros(amountDue(invoice))}</span>}
                  <span className="md:hidden">{cobro}</span>
                </span>
              </td>
              <td className="hidden px-3 py-2 md:table-cell">{cobro}</td>
              <td className="py-1 pr-3 text-right whitespace-nowrap sm:pr-5">
                <InvoiceActions invoice={invoice} replaced={replacedBy !== undefined} busy={busy} onDownload={() => onDownload(invoice)} />
              </td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr className="border-t border-line font-semibold">
          <td colSpan={3} className="hidden py-3 pr-3 pl-5 sm:table-cell">{shown}</td>
          <td className="py-3 pr-3 pl-5 sm:hidden">{shown}</td>
          <td className="hidden px-3 py-3 text-right sm:table-cell">{count}</td>
          <td className="px-3 py-3 text-right">{euros(cents)}</td>
          <td className="hidden md:table-cell" />
          <td />
        </tr>
      </tfoot>
    </table>
  );
}
