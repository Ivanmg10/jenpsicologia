import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { lastDayOfMonth } from '../domain/invoices';
import { conceptOf } from '../domain/template';
import { formatInvoiceNumber, nextSequence } from '../domain/numbering';
import type { Invoice, InvoiceLine, InvoiceTemplate, Patient, Session, Settings } from '../domain/types';
import type { DocumentContext } from './render';

// The template editor's live preview: an invented invoice drawn by the real PDF code, then its first page on a canvas
// by pdf.js (the legacy build, for older iPhone Safari). pdf.js loads only when the preview first draws.

const patient: Patient = {
  id: 'preview',
  number: 1,
  name: 'Lucía Fernández Ortega',
  status: 'active',
  dni: '11111111H',
  modality: 'online',
  priceCents: 6000,
  defaultPayment: 'transfer',
  since: null,
  address: 'Calle de la Gloria, 12',
  postalCode: '30003',
  city: 'Murcia',
  province: 'Murcia',
  phone: '600 123 456',
};

/**
 * Her next invoice to an invented patient this month: three online sessions, one in person and an informe (so her
 * informe concept shows as she edits it), paid by transfer.
 */
export function previewInvoice(
  settings: Pick<Settings, 'fiscal' | 'numbering'>,
  draft: { template: InvoiceTemplate; legalText: string },
  today = new Date(),
): { invoice: Invoice; sessions: Session[]; patient: Patient } {
  const year = Math.max(today.getFullYear(), settings.numbering.last?.year ?? 0);
  const month = `${year}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const sessions = (['online', 'online', 'online', 'inPerson'] as const).map(
    (modality, i): Session => ({
      id: `preview-${i}`,
      patientId: patient.id,
      date: `${month}-${String(3 + 7 * i).padStart(2, '0')}`,
      time: '10:00',
      modality,
      priceCents: modality === 'online' ? 6000 : 5000,
      status: 'done',
      payment: 'transfer',
      source: 'panel',
    }),
  );
  const report: Session = { id: 'preview-informe', patientId: patient.id, kind: 'report', date: `${month}-26`, time: '', modality: 'online', priceCents: 9000, status: 'done', payment: 'transfer', source: 'panel' };
  sessions.push(report);
  const lines = sessions.map(
    (s): InvoiceLine => ({ description: conceptOf(draft.template, s), date: s.date, sessionId: s.id, quantity: 1, unitCents: s.priceCents, amountCents: s.priceCents }),
  );
  const sequence = nextSequence(settings.numbering, year);
  const invoice: Invoice = {
    kind: 'patient',
    patientId: patient.id,
    month,
    date: lastDayOfMonth(month),
    billTo: { name: patient.name, taxId: patient.dni!, address: patient.address, postalCode: patient.postalCode, city: patient.city, province: patient.province, phone: patient.phone },
    lines,
    totalCents: lines.reduce((sum, l) => sum + l.amountCents, 0),
    series: 'general',
    sequence,
    year,
    number: formatInvoiceNumber(settings.numbering, sequence, year),
    issuer: settings.fiscal,
    legalText: draft.legalText,
    template: draft.template,
  };
  return { invoice, sessions, patient };
}

/** The preview's PDF bytes, drawn by the same code as her downloads. */
export async function previewPdf(preview: ReturnType<typeof previewInvoice>, context: Pick<DocumentContext, 'logos' | 'methods'>): Promise<Uint8Array> {
  const { invoicePdf } = await import('./render');
  return invoicePdf(preview.invoice, { ...context, sessions: new Map(preview.sessions.map((s) => [s.id, s])), patients: new Map([[preview.patient.id, preview.patient]]) });
}

/** Runs one job at a time and, of those asked for meanwhile, only the newest: typing never piles up renders. Jobs handle their own errors. */
export function latestOnly(): (job: () => Promise<void>) => void {
  let running = false;
  let next: (() => Promise<void>) | null = null;
  const run = async (job: () => Promise<void>) => {
    running = true;
    try {
      await job();
    } finally {
      running = false;
      const queued = next;
      next = null;
      if (queued) void run(queued);
    }
  };
  return (job) => {
    if (running) next = job;
    else void run(job);
  };
}

let pdfjs: Promise<{ lib: typeof import('pdfjs-dist/legacy/build/pdf.mjs'); worker: import('pdfjs-dist/legacy/build/pdf.mjs').PDFWorker }> | null = null;

/** pdf.js and one worker for every redraw (starting a worker costs more than drawing a page). */
function loadPdfjs() {
  pdfjs ??= import('pdfjs-dist/legacy/build/pdf.mjs').then((lib) => {
    lib.GlobalWorkerOptions.workerSrc = workerUrl;
    return { lib, worker: new lib.PDFWorker() };
  });
  pdfjs.catch(() => (pdfjs = null));
  return pdfjs;
}

/** Draws the PDF's first page to fill the canvas's width, sharp on the screen's pixel ratio. */
export async function drawFirstPage(canvas: HTMLCanvasElement, bytes: Uint8Array): Promise<void> {
  const { lib, worker } = await loadPdfjs();
  const task = lib.getDocument({ data: bytes, worker });
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const width = page.getViewport({ scale: 1 }).width;
    const viewport = page.getViewport({ scale: (canvas.clientWidth / width) * (window.devicePixelRatio || 1) });
    // Draw off screen, then copy, so the old page stays until the new one is ready.
    const scratch = document.createElement('canvas');
    scratch.width = Math.round(viewport.width);
    scratch.height = Math.round(viewport.height);
    await page.render({ canvas: scratch, viewport }).promise;
    canvas.width = scratch.width;
    canvas.height = scratch.height;
    canvas.getContext('2d')?.drawImage(scratch, 0, 0);
  } finally {
    await task.destroy();
  }
}
