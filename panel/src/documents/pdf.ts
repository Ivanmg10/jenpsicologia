import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from 'pdf-lib';
import { amountDue } from '../domain/clinic';
import { idText } from '../domain/idDocument';
import { templatePresets } from '../domain/template';
import type { BillTo, FiscalData, Invoice, InvoiceTemplate, Month } from '../domain/types';
import { dateShort, eurosInvoice, percentNumber } from '../format';
import type { PaymentLine } from './payment';

// Her invoice template (a Google Sheet she exported to PDF) drawn on A4 from the invoice's own template snapshot.
// Coordinates are her sheet's pixels: the export fits the sheet to the page at SCALE from ORIGIN, and every position
// and size below was read from that PDF, so ours lays out like hers. The PDF is paper, not a themed screen: it keeps
// the template's colours whatever theme the panel shows.

/** TTF bytes for each role (pdf-lib cannot embed woff2); roles may share a file. */
export interface InvoiceFonts {
  name: Uint8Array;
  title: Uint8Array;
  regular: Uint8Array;
  bold: Uint8Array;
  italic: Uint8Array;
}

export interface InvoiceAssets {
  fonts: InvoiceFonts;
  /** PNG or JPEG bytes of the template's logo; null for none. */
  logo: Uint8Array | null;
}

export interface InvoiceExtras {
  /** How it was or will be paid (documents/payment.ts); null leaves the line out. */
  payment: PaymentLine | null;
  /** PNG of the VeriFactu QR, only while sending to the AEAT is active; null prints none and leaves no gap. */
  qr: Uint8Array | null;
}

const SCALE = 0.58903458;
const ORIGIN = { x: 50.4, y: 54 };
const A4 = { width: 595.28, height: 841.89 };

/** Columns: text, the invoice number, the right edges of Cantidad and Precio total, the table's fill and rules. */
const X = { left: 101, number: 512, qty: 620, amount: 738, tableLeft: 97, tableRight: 742, bandLeft: -1, bandRight: 840 };
const SIZE = { name: 22.1, body: 13, title: 42.9, date: 16.9, heading: 15.6, notes: 11.7, total: 26, small: 11.7 };
/** Baseline steps: between items (one field each; her "A la atención de" rows are a little taller), between the lines of one item, between note lines. */
const LEAD = { item: 22, client: 22.25, line: 16.2, notes: 14.6 };
/** Her three table rows span 78.5 px. */
const ROW = 26.17;
/** The lowest baseline a page takes: 36 pt above the paper's edge. */
const BOTTOM = (A4.height - 36 - ORIGIN.y) / SCALE;
/** Where her logo sits beside her name; any logo is fitted inside this box. */
const LOGO = { x: 556.1, y: 57.5, width: 177.6, height: 147.5 };
/** The AEAT's QR: 40 x 40 mm. */
const QR = (40 * 72) / 25.4 / SCALE;
/** Widest text beside the logo and the invoice number columns. */
const WIDTH = { issuer: 440, client: 400, notes: 439 };

const hex = (value: string): RGB => rgb(...([1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255) as [number, number, number]));
const C = { text: hex('#666666'), strong: hex('#434343'), ink: hex('#000000'), faint: hex('#999999'), stripe: hex('#f3f3f3'), rule: hex('#b7b7b7') };

interface Fonts {
  name: PDFFont;
  title: PDFFont;
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
}

interface Style {
  font: PDFFont;
  size: number;
  color: RGB;
  align?: 'left' | 'right';
}

const widthOf = (value: string, style: Pick<Style, 'font' | 'size'>): number => style.font.widthOfTextAtSize(value, style.size * SCALE) / SCALE;

/** Draws one line with its baseline at `baseline`, left-aligned at x or right-aligned to it. Returns its right edge. */
function text(page: PDFPage, value: string, x: number, baseline: number, style: Style): number {
  const left = style.align === 'right' ? x - widthOf(value, style) : x;
  page.drawText(value, { x: ORIGIN.x + left * SCALE, y: A4.height - ORIGIN.y - baseline * SCALE, font: style.font, size: style.size * SCALE, color: style.color });
  return left + widthOf(value, style);
}

function rect(page: PDFPage, x1: number, y1: number, x2: number, y2: number, color: RGB): void {
  page.drawRectangle({ x: ORIGIN.x + x1 * SCALE, y: A4.height - ORIGIN.y - y2 * SCALE, width: (x2 - x1) * SCALE, height: (y2 - y1) * SCALE, color });
}

function rule(page: PDFPage, y: number): void {
  const at = A4.height - ORIGIN.y - y * SCALE;
  page.drawLine({ start: { x: ORIGIN.x + X.tableLeft * SCALE, y: at }, end: { x: ORIGIN.x + X.tableRight * SCALE, y: at }, thickness: SCALE, color: C.rule });
}

/** Splits text into lines that fit `width` sheet pixels, keeping her own line breaks. */
export function wrap(value: string, style: Pick<Style, 'font' | 'size'>, width: number): string[] {
  return value.split('\n').flatMap((paragraph) => {
    const lines: string[] = [];
    let current = '';
    for (const word of paragraph.split(/ +/).filter(Boolean)) {
      const next = current ? `${current} ${word}` : word;
      if (current && widthOf(next, style) > width) {
        lines.push(current);
        current = word;
      } else current = next;
    }
    return [...lines, current];
  });
}

export interface PrintedLine {
  description: string;
  quantity: number;
  /** One unit's price, the same for every unit the line counts. */
  unitCents: number;
  amountCents: number;
  /**
   * The Cantidad cell: the count with its unit price, "7 × 42,00 €" (RD 1619/2012 art. 6.1.f: "incluyendo el precio
   * unitario sin Impuesto"), or "1" on a line that is one session, whose Precio total is its price.
   */
  count: string;
}

/**
 * The table's lines: one per modality and price (sessions counted, amounts added, in first-seen order), so each has one
 * unit price, or one per session with its date.
 */
export function printedLines(invoice: Pick<Invoice, 'lines'>, template: Pick<InvoiceTemplate, 'lines'>): PrintedLine[] {
  const counted = (line: Omit<PrintedLine, 'count'>, oneSession: boolean): PrintedLine => ({
    ...line,
    count: oneSession && line.quantity === 1 ? '1' : `${line.quantity} × ${eurosInvoice(line.unitCents)}`,
  });
  if (template.lines === 'session') {
    return invoice.lines.map((l) =>
      counted({ description: l.date ? `${l.description} (${dateShort(l.date)})` : l.description, quantity: l.quantity, unitCents: l.unitCents, amountCents: l.amountCents }, true),
    );
  }
  const grouped = new Map<string, Omit<PrintedLine, 'count'>>();
  for (const l of invoice.lines) {
    const key = JSON.stringify([l.description, l.unitCents]);
    const seen = grouped.get(key);
    grouped.set(key, { description: l.description, quantity: (seen?.quantity ?? 0) + l.quantity, unitCents: l.unitCents, amountCents: (seen?.amountCents ?? 0) + l.amountCents });
  }
  return [...grouped.values()].map((line) => counted(line, false));
}

/**
 * The month a monthly invoice bills, printed as the date of its services. RD 1619/2012 art. 6.1.i requires "La fecha en
 * que se hayan efectuado las operaciones que se documentan o en la que, en su caso, se haya recibido el pago anticipado,
 * siempre que se trate de una fecha distinta a la de expedición de la factura" (BOE-A-2012-14696, consolidated text of
 * 31/03/2026), and every invoice here gathers a calendar month's sessions (art. 13.1, facturas recapitulativas), so
 * every one, and the rectificativa that replaces it, names its month.
 */
export const servicesLine = (month: Month): string =>
  `Servicios prestados en ${new Date(`${month}-01T12:00:00`).toLocaleDateString('es-ES', { month: 'long' })} de ${month.slice(0, 4)}`;

/** "30007 Murcia (Murcia)", as her template writes the postcode, city and province; what is missing is left out. */
export function placeLine({ postalCode, city, province }: Pick<BillTo, 'postalCode' | 'city' | 'province'>): string {
  const place = [postalCode, city || province].filter(Boolean).join(' ');
  return city && province ? `${place} (${province})` : place;
}

/** Her details under her name: her NIF and address always, the other fields the template shows, then her own lines. */
function issuerItems(issuer: FiscalData, t: InvoiceTemplate): string[][] {
  const items = [
    t.show.profession ? issuer.profession : '',
    issuer.taxId,
    issuer.address,
    t.show.licence && issuer.licence ? `Colegiada ${issuer.licence}` : '',
    t.show.phone ? issuer.phone : '',
    t.show.email ? issuer.email : '',
    ...t.headerLines,
  ];
  return items.filter((item): item is string => !!item?.trim()).map((item) => item.split('\n').filter((l) => l.trim()));
}

/** The person billed: name, NIF and address always, the phone when the template shows it. */
function clientItems(billTo: BillTo, t: InvoiceTemplate): string[][] {
  const items = [
    billTo.name,
    billTo.taxId ? idText(billTo.taxId, billTo.foreignId) : '',
    billTo.address ?? '',
    placeLine(billTo),
    t.show.clientPhone ? (billTo.phone ?? '') : '',
  ];
  return items.filter((item) => item.trim()).map((item) => item.split('\n').filter((l) => l.trim()));
}

/** Draws items one `lead` apart from `after`, wrapping each line to `width`; returns the last baseline. */
function drawItems(page: PDFPage, items: string[][], x: number, after: number, width: number, style: Style, lead = LEAD.item): number {
  let y = after;
  for (const item of items) {
    item.flatMap((line) => wrap(line, style, width)).forEach((line, i) => {
      y += i === 0 ? lead : LEAD.line;
      text(page, line, x, y, style);
    });
  }
  return y;
}

const isPng = (bytes: Uint8Array) => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;

/** The invoice as PDF bytes, laid out by its template; as many pages as its lines need. */
export async function buildInvoicePdf(invoice: Invoice, assets: InvoiceAssets, extras: InvoiceExtras): Promise<Uint8Array> {
  const t = invoice.template ?? templatePresets['su-diseno'];
  const color = { band: hex(t.colors.band), accent: hex(t.colors.accent), heading: hex(t.colors.heading), labels: hex(t.colors.labels) };
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const embedded = new Map<Uint8Array, Promise<PDFFont>>();
  const embed = (bytes: Uint8Array) => {
    if (!embedded.has(bytes)) embedded.set(bytes, doc.embedFont(bytes, { subset: true }));
    return embedded.get(bytes)!;
  };
  const { fonts: files } = assets;
  const [name, title, regular, bold, italic] = await Promise.all([files.name, files.title, files.regular, files.bold, files.italic].map(embed));
  const fonts: Fonts = { name, title, regular, bold, italic };
  const logo = assets.logo ? await (isPng(assets.logo) ? doc.embedPng(assets.logo) : doc.embedJpg(assets.logo)) : null;
  const qr = extras.qr ? await doc.embedPng(extras.qr) : null;

  // Fixed dates keep a re-download byte-identical to the first.
  const stamp = new Date(invoice.verifactu?.generatedAt ?? `${invoice.date}T12:00:00`);
  doc.setTitle(`Factura ${invoice.number}`);
  doc.setAuthor(invoice.issuer.name);
  doc.setSubject(`Factura ${invoice.number} · ${invoice.billTo.name}`);
  doc.setCreator('Panel Edén Psicología');
  doc.setLanguage('es-ES');
  doc.setCreationDate(stamp);
  doc.setModificationDate(stamp);

  const body = (c: RGB = C.text): Style => ({ font: fonts.regular, size: SIZE.body, color: c });
  const newPage = (): PDFPage => {
    const page = doc.addPage([A4.width, A4.height]);
    if (t.show.band) rect(page, X.bandLeft, -1, X.bandRight, 15, color.band);
    return page;
  };
  let page = newPage();

  // The tax QR goes first on page 1 (Orden HAC/1177/2024 art. 21), above everything but the logo.
  let nameBaseline = 131.77;
  if (qr) {
    text(page, 'QR tributario:', X.left, 36, body(C.strong));
    page.drawImage(qr, { x: ORIGIN.x + X.left * SCALE, y: A4.height - ORIGIN.y - (44 + QR) * SCALE, width: QR * SCALE, height: QR * SCALE });
    text(page, 'Factura verificable en la sede electrónica de la AEAT', X.left, 44 + QR + 16, body(C.strong));
    nameBaseline = 44 + QR + 16 + 40;
  }
  if (logo) page.drawImage(logo, fitted(logo));

  // Her details, then "Factura" clear of them and of the logo.
  let y = nameBaseline - LEAD.item;
  for (const line of wrap(invoice.issuer.name, { font: fonts.name, size: SIZE.name }, WIDTH.issuer)) {
    y += LEAD.item;
    text(page, line, X.left, y, { font: fonts.name, size: SIZE.name, color: color.heading });
  }
  y = drawItems(page, issuerItems(invoice.issuer, t), X.left, y, WIDTH.issuer, body());
  const titleBaseline = Math.max(y + 100.47, logo ? LOGO.y + LOGO.height + 33.5 : 0);
  const { rectification } = invoice;
  const heading = rectification ? 'Factura rectificativa' : 'Factura';
  text(page, heading, X.left, titleBaseline, { font: fonts.title, size: SIZE.title, color: color.accent });
  const dateStyle: Style = { font: fonts.bold, size: SIZE.date, color: color.heading };
  text(page, 'Fecha emisión:', X.left, titleBaseline + 30.35, dateStyle);
  text(page, dateShort(invoice.date), X.left, titleBaseline + 51.35, dateStyle);

  // Who it is for, and its number.
  const head = titleBaseline + 114.94;
  const headStyle: Style = { font: fonts.bold, size: SIZE.heading, color: C.strong };
  text(page, 'A la atención de', X.left, head, headStyle);
  text(page, 'N.º de factura', X.number, head, headStyle);
  const after = head + 0.34; // her first value sits 22.59 below the heading
  const client = drawItems(page, clientItems(invoice.billTo, t), X.left, after, WIDTH.client, body(), LEAD.client);
  const numbers = drawItems(page, [[invoice.number]], X.number, after, X.tableRight - X.number, body(), LEAD.client);
  let below = Math.max(client, numbers);

  // A rectificativa names the invoice it corrects and why, across the page above its lines (RD 1619/2012 art. 15).
  if (rectification) {
    const { number, date } = rectification.corrected;
    below = drawItems(page, [[`Rectifica la factura N.º ${number} de ${dateShort(date)}`]], X.left, below + 14, X.tableRight - X.left, body(C.strong));
    below = drawItems(page, [[`Motivo: ${rectification.reason}.`]], X.left, below, X.tableRight - X.left, body());
  }

  // Lines, with the header repeated on every page they reach.
  let ruleY = below + 27.44;
  rule(page, ruleY);
  const tableHeader = (baseline: number) => {
    const style: Style = { font: fonts.bold, size: SIZE.heading, color: color.accent };
    text(page, 'Descripción', X.left, baseline, style);
    text(page, 'Cantidad', X.qty, baseline, { ...style, align: 'right' });
    text(page, 'Precio total', X.amount, baseline, { ...style, align: 'right' });
  };
  tableHeader(ruleY + 45.97);
  const printed = printedLines(invoice, t);
  // The Cantidad column widens to its longest "7 × 42,00 €"; the description wraps in what is left.
  const countWidth = Math.max(widthOf('Cantidad', { font: fonts.bold, size: SIZE.heading }), ...printed.map((l) => widthOf(l.count, body())));
  const descriptionWidth = X.qty - countWidth - 24 - X.left;
  const lines: (PrintedLine | null)[] = printed;
  // Her table always shows at least three rows.
  while (lines.length < 3) lines.push(null);
  let top = ruleY + 60.5;
  text(page, servicesLine(invoice.month), X.left, top + 17.06, body(C.strong));
  top += ROW;
  lines.forEach((line, index) => {
    const description = line ? wrap(line.description, body(), descriptionWidth) : [''];
    const height = ROW + (description.length - 1) * LEAD.line;
    if (top + height > BOTTOM) {
      rule(page, top);
      page = newPage();
      text(page, `${heading} ${invoice.number} · ${dateShort(invoice.date)}`, X.left, 40, { ...body(C.faint), size: SIZE.small });
      tableHeader(75);
      top = 90;
    }
    if (t.show.stripes && index % 2 === 0) rect(page, X.tableLeft, top, X.tableRight, top + height, C.stripe);
    if (line) {
      description.forEach((l, i) => text(page, l, X.left, top + 17.06 + i * LEAD.line, body(C.ink)));
      // Bottom-aligned in its cell, as her sheet has it.
      text(page, line.count, X.qty, top + height - 3.7, { ...body(), align: 'right' });
      text(page, eurosInvoice(line.amountCents), X.amount, top + 17.06, { ...body(), align: 'right' });
    }
    top += height;
  });
  rule(page, top);

  // Notes and payment on the left, totals on the right, kept together.
  const notesStyle: Style = { font: fonts.regular, size: SIZE.notes, color: C.strong };
  const notes = invoice.legalText.trim() ? wrap(invoice.legalText.trim(), notesStyle, WIDTH.notes) : [];
  const paymentAt = (b: number) => Math.max(b + 70.56, b + 43.34 + (notes.length - 1) * LEAD.notes + 27.22);
  let b = top;
  if (Math.max(paymentAt(b), b + 112.62) > BOTTOM) {
    page = newPage();
    b = 30;
  }
  const labelStyle: Style = { ...body(color.labels), align: 'right' };
  const { retention } = invoice;
  // With a retention the invoice's total and what is paid differ, so each row says which it is: "podría incluir en la
  // factura ambos importes, 'Importe total factura' (que es el que aparece en el QR tributario) y 'Total a pagar',
  // debidamente diferenciados" (AEAT, "Aclaraciones a dudas de los desarrolladores" v1.3, 4/12/2025, section 20,
  // https://sede.agenciatributaria.gob.es/static_files/AEAT_Desarrolladores/EEDD/IVA/VERI-FACTU/FAQs-Desarrolladores.pdf).
  text(page, retention ? 'Importe total factura' : 'Subtotal', X.qty, b + 19.56, labelStyle);
  text(page, eurosInvoice(invoice.totalCents), X.amount, b + 19.56, { font: fonts.bold, size: SIZE.body, color: C.ink, align: 'right' });
  if (notes.length) {
    text(page, 'Notas:', X.left, b + 28.33, body(C.faint));
    notes.forEach((l, i) => text(page, l, X.left, b + 43.34 + i * LEAD.notes, notesStyle));
  }
  if (extras.payment && t.show.payment) {
    const at = paymentAt(b);
    const end = text(page, `${extras.payment.lead} `, X.left, at, body(C.strong));
    text(page, `${extras.payment.how}.`, end, at, { font: fonts.italic, size: SIZE.body, color: C.strong });
  }
  // Her clinic template: the IRPF the clinic withholds, on the row between the total and IVA, taken off what it pays.
  if (retention) {
    text(page, `RETENCIÓN (${percentNumber(retention.percent)}%)`, X.qty, b + 47.06, labelStyle);
    text(page, `-${eurosInvoice(retention.amountCents)}`, X.amount, b + 47.06, { font: fonts.bold, size: SIZE.body, color: C.text, align: 'right' });
  }
  // Her IVA label carries the note's asterisk when the note is a footnote.
  text(page, `I.V.A. (0%)${invoice.legalText.trim().startsWith('*') ? '*' : ''}`, X.qty, b + 74.56, labelStyle);
  text(page, eurosInvoice(0), X.amount, b + 74.56, { font: fonts.bold, size: SIZE.body, color: C.text, align: 'right' });
  const due = eurosInvoice(amountDue(invoice));
  const totalStyle: Style = { font: fonts.bold, size: SIZE.total, color: color.accent, align: 'right' };
  if (retention) text(page, 'Total a pagar', X.amount - widthOf(due, totalStyle) - 12, b + 112.62, labelStyle);
  text(page, due, X.amount, b + 112.62, totalStyle);

  const pages = doc.getPages();
  if (pages.length > 1) {
    pages.forEach((p, i) => text(p, `Página ${i + 1} de ${pages.length}`, X.amount, BOTTOM + 24, { ...body(C.faint), size: SIZE.small, align: 'right' }));
  }
  return doc.save();
}

/** The logo inside its box, as large as fits, centred. */
function fitted(logo: PDFImage) {
  const scale = Math.min(LOGO.width / logo.width, LOGO.height / logo.height);
  const width = logo.width * scale;
  const height = logo.height * scale;
  const x = LOGO.x + (LOGO.width - width) / 2;
  const y = LOGO.y + (LOGO.height - height) / 2;
  return { x: ORIGIN.x + x * SCALE, y: A4.height - ORIGIN.y - (y + height) * SCALE, width: width * SCALE, height: height * SCALE };
}
