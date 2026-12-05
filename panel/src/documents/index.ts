import { paymentMethodsOf } from '../domain/labels';
import type { Invoice, Month } from '../domain/types';
import { getData } from '../store';
import { saveFile } from './save';
import { invoiceFileName } from './zip';

// Invoice documents. The PDF and ZIP code (pdf-lib, fontkit, fflate) loads on the first download, not with the panel.

export { invoiceFileName };

const context = () => {
  const { sessions, patients, settings, invoices } = getData();
  return {
    sessions: new Map(sessions.map((s) => [s.id, s])),
    patients: new Map(patients.map((p) => [p.id, p])),
    methods: paymentMethodsOf(settings),
    logos: settings.logos ?? {},
    invoices,
  };
};

/** "Facturas noviembre 2026.zip". */
export const monthZipName = (month: Month): string =>
  `Facturas ${new Date(`${month}-01T12:00:00`).toLocaleDateString('es-ES', { month: 'long' })} ${month.slice(0, 4)}.zip`;
/** "Facturas 4T 2026.zip". */
export const quarterZipName = (year: number, quarter: number): string => `Facturas ${quarter}T ${year}.zip`;

/** Downloads one invoice as a PDF named after its number. */
export async function downloadInvoicePdf(invoice: Invoice): Promise<void> {
  const { invoicePdf } = await import('./render');
  saveFile(await invoicePdf(invoice, context()), invoiceFileName(invoice), 'application/pdf');
}

/** Downloads several invoices as one ZIP of PDFs, plus a summary sheet when `withSummary`. */
export async function downloadInvoicesZip(invoices: Invoice[], zipName: string, withSummary = false): Promise<void> {
  const { invoicesZip } = await import('./render');
  const name = zipName.toLowerCase().endsWith('.zip') ? zipName : `${zipName}.zip`;
  saveFile(await invoicesZip(invoices, withSummary, context()), name, 'application/zip');
}
