import { strToU8, zipSync, type Zippable } from 'fflate';
import { amountDue } from '../domain/clinic';
import { idText } from '../domain/idDocument';
import { ledgerTotal, periodLedger, type LedgerRow } from '../domain/rectify';
import type { Choice, Invoice, Session } from '../domain/types';
import { dateShort } from '../format';
import { invoicePayment, methodsText } from './payment';

/** "Factura 2026-108.pdf", safe on every file system. */
export const invoiceFileName = (invoice: Pick<Invoice, 'number'>): string => `Factura ${invoice.number.replace(/[\\/:*?"<>|]/g, '-')}.pdf`;

// Spanish Excel reads semicolons and decimal commas, and needs the BOM to show accents.
const amount = (cents: number): string => (cents / 100).toFixed(2).replace('.', ',');
const cell = (value: string): string => (/[;"\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

const withheld = (invoice: Invoice): number => invoice.retention?.amountCents ?? 0;

/** Why a row adds as it does, for the asesora. */
function note({ invoice, sign, replacedBy }: LedgerRow): string {
  if (sign === 0) return `Sustituida por la ${replacedBy!.number}: no suma`;
  if (sign === -1) return `Sustituida por la ${replacedBy!.number}: resta lo que sumó en su trimestre`;
  return invoice.corrects ? `Sustituye a la ${invoice.corrects}` : '';
}

/**
 * The quarter sheet for the asesora: one row per invoice issued in it (base, the IRPF withheld for her modelo 130, what
 * is paid), then the totals, each sale counted once (periodLedger: a replaced invoice is listed and not added, one
 * replaced from an earlier quarter is taken back). `all` holds every invoice a rectificativa in it may replace.
 */
export function summaryCsv(invoices: Invoice[], all: Invoice[], sessions: ReadonlyMap<string, Session>, labels: readonly Choice[]): string {
  const ledger = periodLedger(invoices, all);
  const rows = ledger.map((row) => {
    const { invoice } = row;
    const { paid, methods } = invoicePayment(invoice, sessions);
    const cobro = row.sign === -1 || paid === null ? '' : paid ? methodsText(methods, labels) : 'Pendiente';
    const signed = (cents: number) => amount(row.sign === -1 ? -cents : cents);
    return [invoice.number, dateShort(invoice.date), invoice.billTo.name, idText(invoice.billTo.taxId, invoice.billTo.foreignId), signed(invoice.totalCents), signed(withheld(invoice)), signed(amountDue(invoice)), cobro, note(row)];
  });
  const sum = (of: (invoice: Invoice) => number) => amount(ledgerTotal(ledger, of));
  const totals = ['Total', '', '', '', sum((i) => i.totalCents), sum(withheld), sum(amountDue), '', ''];
  const lines = [['Nº', 'Fecha', 'Cliente', 'NIF', 'Base imponible', 'Retención IRPF', 'Total a pagar', 'Cobro', 'Nota'], ...rows, totals];
  return '\uFEFF' + lines.map((row) => row.map(cell).join(';')).join('\r\n') + '\r\n';
}

/** One ZIP of the PDFs (already compressed, so stored as they are) plus the optional summary. */
export function zipInvoices(pdfs: { invoice: Invoice; bytes: Uint8Array }[], summary: string | null): Uint8Array {
  const files: Zippable = {};
  for (const { invoice, bytes } of pdfs) files[invoiceFileName(invoice)] = [bytes, { level: 0 }];
  if (summary !== null) files['Resumen.csv'] = strToU8(summary);
  return zipSync(files);
}
