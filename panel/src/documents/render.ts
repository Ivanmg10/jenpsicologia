import { templatePresets } from '../domain/template';
import type { Choice, Invoice, Patient, Session } from '../domain/types';
import { printedQrUrl, verifactuQrDataUrl } from '../domain/verifactu';
import { dataUrlBytes, invoiceAssets } from './assets';
import { paymentLine } from './payment';
import { buildInvoicePdf } from './pdf';
import { summaryCsv, zipInvoices } from './zip';

// The heavy half of the documents module (pdf-lib, fontkit, fflate), loaded only when she downloads or previews.

export interface DocumentContext {
  sessions: ReadonlyMap<string, Session>;
  patients: ReadonlyMap<string, Patient>;
  /** Her payment methods (Settings.paymentMethods), for their labels. */
  methods: readonly Choice[];
  /** Logos she uploaded (Settings.logos). */
  logos: Record<string, string>;
  /** Every issued invoice: the invoices a period's rectificativas replace (summaryCsv). */
  invoices: Invoice[];
}

export async function invoicePdf(invoice: Invoice, context: Omit<DocumentContext, 'invoices'>): Promise<Uint8Array<ArrayBuffer>> {
  const qrUrl = printedQrUrl(invoice.verifactu);
  const [assets, qr] = await Promise.all([
    invoiceAssets(invoice.template ?? templatePresets['su-diseno'], context.logos),
    qrUrl ? verifactuQrDataUrl(qrUrl) : null,
  ]);
  const payment = paymentLine(invoice, context.sessions, context.patients, context.methods);
  return new Uint8Array(await buildInvoicePdf(invoice, assets, { payment, qr: qr ? dataUrlBytes(qr) : null }));
}

export async function invoicesZip(invoices: Invoice[], withSummary: boolean, context: DocumentContext): Promise<Uint8Array<ArrayBuffer>> {
  const pdfs = [];
  // One at a time: a phone has little memory and the fonts are already loaded after the first.
  for (const invoice of invoices) pdfs.push({ invoice, bytes: await invoicePdf(invoice, context) });
  return new Uint8Array(zipInvoices(pdfs, withSummary ? summaryCsv(invoices, context.invoices, context.sessions, context.methods) : null));
}
