import fontkit from '@pdf-lib/fontkit';
import { unzlibSync } from 'fflate';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it, vi } from 'vitest';
import { builtInPaymentMethods } from '../domain/labels';
import { herNotes, templatePresets } from '../domain/template';
import { herClinicLines, percentOf } from '../domain/clinic';
import { buildClinicInvoice } from '../domain/invoices';
import type { Clinic, Invoice, InvoiceTemplate } from '../domain/types';
import { eurosInvoice } from '../format';
import { sampleSettings } from '../sample';
import { herLogo, invoiceOf, sampleInvoices, testAssets, testFonts } from './fixtures';
import { buildInvoicePdf, placeLine, printedLines, type InvoiceExtras } from './pdf';

vi.mock('./assets', async (original) => ({ ...(await original<typeof import('./assets')>()), invoiceAssets: async () => testAssets }));

const hers = templatePresets['su-diseno'];
const address = { address: 'Calle de la Gloria, 12', postalCode: '30003', city: 'Murcia', province: 'Murcia', phone: '600 123 456' };
const lucia: Invoice = {
  ...invoiceOf('lucia'),
  billTo: { ...invoiceOf('lucia').billTo, ...address },
  issuer: { ...invoiceOf('lucia').issuer, taxId: '12345678Z', address: 'Calle Inventada, 1\n30001 Murcia (Murcia)', phone: '(34) 600000000' },
  legalText: herNotes,
};
const paid: InvoiceExtras = { payment: { lead: 'Pagado mediante', how: 'transferencia' }, qr: null };

/** Euros as the text reads back, spaces normalised. */
const euros = (cents: number) => eurosInvoice(cents).replace(/\s/g, ' ');

/** The PDF's text as pdf.js reads it, line by line, top to bottom per page, spaces normalised. */
async function textOf(bytes: Uint8Array): Promise<string[]> {
  const pdf = await getDocument({ data: bytes.slice(), useSystemFonts: false }).promise;
  const lines: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const content = await (await pdf.getPage(n)).getTextContent();
    const rows = new Map<number, { x: number; s: string }[]>();
    for (const item of content.items) {
      if (!('str' in item) || !item.str) continue;
      const y = Math.round(item.transform[5]);
      rows.set(y, [...(rows.get(y) ?? []), { x: item.transform[4], s: item.str }]);
    }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) {
      lines.push(rows.get(y)!.sort((a, b) => a.x - b.x).map((p) => p.s).join(' ').replace(/\s+/g, ' ').trim());
    }
  }
  return lines;
}

const render = (invoice: Invoice, extras: InvoiceExtras = paid, template: InvoiceTemplate = hers) => buildInvoicePdf({ ...invoice, template }, testAssets, extras);

describe('buildInvoicePdf, her design', () => {
  it('returns one A4 page for a month of sessions', async () => {
    const bytes = await render(lucia);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe(`Factura ${lucia.number}`);
    expect(doc.getPage(0).getSize()).toEqual({ width: 595.28, height: 841.89 });
  });

  it('prints her template: her details, Factura, the person billed, one line per modality, notes, payment and totals', async () => {
    const lines = await textOf(await render(lucia));
    const total = euros(lucia.totalCents);
    expect(lines).toEqual([
      'Jennifer Márquez García',
      '12345678Z',
      'Calle Inventada, 1',
      '30001 Murcia (Murcia)',
      '(34) 600000000',
      'Factura',
      'Fecha emisión:',
      '30/11/2026',
      'A la atención de N.º de factura',
      `Lucía Fernández Ortega ${lucia.number}`,
      '11111111H',
      'Calle de la Gloria, 12',
      '30003 Murcia (Murcia)',
      '600 123 456',
      'Descripción Cantidad Precio total',
      'Servicios prestados en noviembre de 2026',
      `Servicios Sanitarios, Atención Psicológica Online ${total}`,
      `${lucia.lines.length} × ${euros(6000)}`,
      `Subtotal ${total}`,
      'Notas:',
      herNotes,
      'Pagado mediante transferencia.',
      'I.V.A. (0%)* 0,00 €',
      total,
    ]);
  });

  it('prints an informe on its own line under the sessions, with its unit price, and keeps the VAT exemption note', async () => {
    const informe = { description: 'Informe psicológico', date: '2026-11-20', sessionId: 'inf-1', quantity: 1, unitCents: 12_000, amountCents: 12_000 };
    const invoice = { ...lucia, lines: [...lucia.lines, informe], totalCents: lucia.totalCents + 12_000 };
    const lines = await textOf(await render(invoice));
    const sessions = euros(lucia.totalCents);
    const total = euros(invoice.totalCents);
    expect(lines.slice(lines.indexOf('Servicios prestados en noviembre de 2026'))).toEqual([
      'Servicios prestados en noviembre de 2026',
      `Servicios Sanitarios, Atención Psicológica Online ${sessions}`,
      `${lucia.lines.length} × ${euros(6000)}`,
      `Informe psicológico ${euros(12_000)}`,
      `1 × ${euros(12_000)}`,
      `Subtotal ${total}`,
      'Notas:',
      herNotes,
      'Pagado mediante transferencia.',
      'I.V.A. (0%)* 0,00 €',
      total,
    ]);
  });

  it("prints her clinic invoice: her rows, the invoice's total labelled as the QR carries it, the retention as a negative row, IVA and the total to pay (AEAT developer FAQ v1.3, section 20)", async () => {
    const clinic: Clinic = { enabled: true, name: 'Clínica de ejemplo', taxId: 'B00000000', address: 'Avenida Inventada, 3', postalCode: '30005', city: 'Murcia', province: 'Murcia', lines: herClinicLines(), retentionPercent: 15, numbering: null };
    const run = buildClinicInvoice(clinic, { basica: 50, otros: 2 }, '2026-10', sampleSettings, '2026-10-31');
    if (run.status !== 'ready') throw new Error('the clinic invoice should issue');
    const invoice = { ...run.invoices[0], issuer: lucia.issuer, legalText: herNotes };
    const lines = await textOf(await render(invoice, { payment: null, qr: null }));
    const from = lines.indexOf('Descripción Cantidad Precio total');
    expect(lines.slice(from)).toEqual([
      'Descripción Cantidad Precio total',
      'Servicios prestados en octubre de 2026',
      `Servicios Sanitarios, Atención Psicológica Básica ${euros(180_000)}`,
      `50 × ${euros(3600)}`,
      `Otros servicios ${euros(8400)}`,
      `2 × ${euros(4200)}`,
      `Importe total factura ${euros(188_400)}`,
      'Notas:',
      herNotes,
      `RETENCIÓN (15%) -${euros(28_260)}`,
      'I.V.A. (0%)* 0,00 €',
      `Total a pagar ${euros(160_140)}`,
    ]);
    expect(lines).toContain(`Clínica de ejemplo ${invoice.number}`);
    expect(lines).toContain('30005 Murcia (Murcia)');
  });

  it('prints a retention with decimals as she writes it, and none on an invoice without one', async () => {
    const withSeven = { ...lucia, retention: { percent: 7.5, amountCents: percentOf(lucia.totalCents, 7.5) } };
    expect((await textOf(await render(withSeven))).some((l) => l.startsWith('RETENCIÓN (7,5%) -'))).toBe(true);
    expect((await textOf(await render(lucia))).join('\n')).not.toMatch(/RETENCIÓN|Total a pagar|Importe total factura/);
    expect(await textOf(await render(lucia))).toContain(`Subtotal ${euros(lucia.totalCents)}`);
  });

  it('prints no tax QR or legend without a QR, and puts both first when sending is active', async () => {
    const without = (await textOf(await render(lucia))).join('\n');
    expect(without).not.toMatch(/QR tributario|verificable/);
    const withQr = await textOf(await render(lucia, { ...paid, qr: herLogo }));
    expect(withQr.slice(0, 3)).toEqual(['QR tributario:', 'Factura verificable en la sede electrónica de la AEAT', 'Jennifer Márquez García']);
  });

  it('says how it will be paid while sessions are unpaid, her IBAN after a transfer, and leaves the line out when nothing says', async () => {
    expect(await textOf(await render(lucia, { ...paid, payment: { lead: 'Pago mediante', how: 'bizum' } }))).toContain('Pago mediante bizum.');
    const transfer = { lead: 'Pago mediante', how: 'transferencia · IBAN ES91 2100 0418 4502 0005 1332' };
    expect(await textOf(await render(lucia, { ...paid, payment: transfer }))).toContain('Pago mediante transferencia · IBAN ES91 2100 0418 4502 0005 1332.');
    expect((await textOf(await render(lucia, { ...paid, payment: null }))).join('\n')).not.toMatch(/Pagado|Pago mediante/);
  });

  it('always prints her NIF, her address and the address of the person billed, whatever a saved template says', async () => {
    // A design saved while the panel still had switches for them.
    const old = { ...hers, show: { ...hers.show, taxId: false, address: false, clientAddress: false } } as InvoiceTemplate;
    const lines = await textOf(await render(lucia, paid, old));
    for (const line of ['12345678Z', 'Calle Inventada, 1', '30001 Murcia (Murcia)', 'Calle de la Gloria, 12', '30003 Murcia (Murcia)']) expect(lines).toContain(line);
  });

  it('shows only the fields her template shows, her extra lines and her own wording', async () => {
    const own: InvoiceTemplate = {
      ...hers,
      headerLines: ['Psicóloga General Sanitaria · Colegiada MU05251'],
      show: { ...hers.show, phone: false, clientPhone: false, payment: false },
    };
    const lines = await textOf(await render({ ...lucia, legalText: 'Exento de IVA.' }, paid, own));
    expect(lines).toContain('Psicóloga General Sanitaria · Colegiada MU05251');
    expect(lines).not.toContain('(34) 600000000');
    expect(lines).not.toContain('600 123 456');
    expect(lines).toContain('Exento de IVA.');
    expect(lines).toContain('I.V.A. (0%) 0,00 €');
    expect(lines.join('\n')).not.toContain('Pagado');
  });

  it('prints one line per session with its date when the template asks', async () => {
    const lines = await textOf(await render(lucia, paid, { ...hers, lines: 'session' }));
    expect(lines).toContain(`Servicios Sanitarios, Atención Psicológica Online (02/11/2026) ${euros(6000)}`);
    expect(lines.filter((l) => l.startsWith('Servicios Sanitarios'))).toHaveLength(lucia.lines.length);
  });

  it('prints the month it bills under the table header, in both line modes, on patient and clinic invoices and rectificativas (RD 1619/2012 art. 6.1.i)', async () => {
    const clinic: Clinic = { enabled: true, name: 'Clínica de ejemplo', taxId: 'B00000000', address: 'Avenida Inventada, 3', lines: herClinicLines(), retentionPercent: 15, numbering: null };
    const run = buildClinicInvoice(clinic, { basica: 20, otros: 2 }, '2026-11', sampleSettings, '2026-12-05');
    if (run.status !== 'ready') throw new Error('the clinic invoice should issue');
    const rectification = { type: 'R1' as const, reason: 'Modificación del importe de la operación', corrected: { number: '26-088', date: '2026-12-05', baseCents: 0, taxCents: 0 } };
    const corrective = { ...run.invoices[0], number: 'R26-001', series: 'rectification' as const, date: '2026-12-09', corrects: '26-088', rectification };
    for (const invoice of [lucia, { ...run.invoices[0], issuer: lucia.issuer }, { ...corrective, issuer: lucia.issuer }]) {
      for (const mode of ['modality', 'session'] as const) {
        const lines = await textOf(await render(invoice, paid, { ...hers, lines: mode }));
        expect(lines[lines.indexOf('Descripción Cantidad Precio total') + 1], `${invoice.number} ${mode}`).toBe('Servicios prestados en noviembre de 2026');
      }
    }
  });

  it('titles a rectificativa, names the invoice it replaces with its date, and says why', async () => {
    const rectification = { type: 'R4' as const, reason: 'Corrección de datos de la factura', corrected: { number: '26-077', date: '2026-09-30', baseCents: lucia.totalCents, taxCents: 0 } };
    const lines = await textOf(await render({ ...lucia, number: 'R26-001', series: 'rectification', corrects: '26-077', rectification }));
    expect(lines).toContain('Factura rectificativa');
    expect(lines).toContain(`Lucía Fernández Ortega R26-001`);
    expect(lines).toContain('Rectifica la factura N.º 26-077 de 30/09/2026');
    expect(lines).toContain('Motivo: Corrección de datos de la factura.');
    // Before the lines it corrects.
    expect(lines.indexOf('Motivo: Corrección de datos de la factura.')).toBeLessThan(lines.indexOf('Descripción Cantidad Precio total'));
    const plain = (await textOf(await render(lucia))).join('\n');
    expect(plain).not.toMatch(/rectifica|Motivo/i);
  });

  it('continues on more pages when the lines do not fit, numbering the pages', async () => {
    const line = lucia.lines[0];
    const long: Invoice = { ...lucia, lines: Array.from({ length: 70 }, (_, i) => ({ ...line, date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}` })) };
    const bytes = await render({ ...long, totalCents: 70 * line.amountCents }, paid, { ...hers, lines: 'session' });
    const pages = (await PDFDocument.load(bytes)).getPageCount();
    expect(pages).toBeGreaterThan(1);
    const lines = await textOf(bytes);
    expect(lines.filter((l) => l.startsWith('Descripción'))).toHaveLength(pages);
    expect(lines).toContain(`Página ${pages} de ${pages}`);
    expect(lines.filter((l) => l.startsWith('Servicios Sanitarios'))).toHaveLength(70);
  });

  it('draws the same bytes twice, so a re-download matches the first', async () => {
    const a = await render(lucia);
    const b = await render(lucia);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });

  it('embeds a JPEG logo she uploaded and prints without a logo', async () => {
    const jpeg = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQAAAAAAAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAGAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCSAAF2/9k='), (c) => c.charCodeAt(0));
    expect((await PDFDocument.load(await buildInvoicePdf(lucia, { ...testAssets, logo: jpeg }, paid))).getPageCount()).toBe(1);
    expect(await textOf(await buildInvoicePdf({ ...lucia, template: templatePresets.minima }, { fonts: testFonts['lora-figtree'], logo: null }, paid))).toContain('Factura');
  });

  it('has a glyph for every character it prints, in both font pairs', () => {
    const printed = [
      ...sampleInvoices.flatMap((i) => [i.number, i.billTo.name, ...i.lines.map((l) => l.description), eurosInvoice(i.totalCents)]),
      herNotes,
      sampleSettings.legalText,
      sampleSettings.fiscal.name,
      'QR tributario: Factura verificable en la sede electrónica de la AEAT Factura rectificativa Rectifica la Fecha emisión: A la atención de N.º de factura',
      'Descripción Cantidad Precio total Subtotal Importe total factura Notas: I.V.A. (0%)* RETENCIÓN (15%) -270,00 € Total a pagar Pagado mediante Forma de pago: Transferencia Bizum Efectivo Tarjeta · IBAN ES91',
      'Servicios prestados en noviembre de 2026 7 × 42,00 €',
      '(34) 1.230,00 € Página 1 de 2 Psicóloga Colegiada ¿?¡!ÁÉÍÓÚÜÑáéíóúüñçÇ ºª/',
    ].join('');
    for (const [pair, fonts] of Object.entries(testFonts)) {
      for (const [role, bytes] of Object.entries(fonts)) {
        const font = fontkit.create(bytes);
        const missing = [...new Set(printed)].filter((c) => !font.hasGlyphForCodePoint(c.codePointAt(0)!));
        expect(missing, `${pair} ${role}`).toEqual([]);
      }
    }
  });
});

describe('invoicePdf', () => {
  it('prints the tax QR only for a record that is being sent, never a test or registro one', async () => {
    const { invoicePdf } = await import('./render');
    const context = { sessions: new Map(), patients: new Map(), methods: builtInPaymentMethods, logos: {} };
    const record = { hash: 'A'.repeat(64), generatedAt: '2026-11-30T20:00:00+01:00', qrUrl: 'https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR?nif=1' };
    for (const status of ['recorded', 'test'] as const) {
      expect((await textOf(await invoicePdf({ ...lucia, verifactu: { ...record, status } }, context))).join('\n')).not.toMatch(/QR tributario|verificable/);
    }
    const sent = { ...record, status: 'pending' as const, qrUrl: 'https://www2.agenciatributaria.gob.es/wlpl/TIKE-CONT/ValidarQR?nif=1' };
    expect(await textOf(await invoicePdf({ ...lucia, verifactu: sent }, context))).toContain('QR tributario:');
  });
});

describe('printedLines', () => {
  const line = (description: string, date: string, amountCents: number) => ({ description, date, quantity: 1, unitCents: amountCents, amountCents });
  const invoice = { lines: [line('Online', '2026-11-02', 6000), line('Presencial', '2026-11-05', 5000), line('Online', '2026-11-09', 5500), line('Online', '2026-11-16', 6000)] };

  it('groups the sessions of each modality at each price, in the order they first appear, each with its unit price (RD 1619/2012 art. 6.1.f)', () => {
    expect(printedLines(invoice, { lines: 'modality' })).toEqual([
      { description: 'Online', quantity: 2, unitCents: 6000, amountCents: 12_000, count: `2 × ${eurosInvoice(6000)}` },
      { description: 'Presencial', quantity: 1, unitCents: 5000, amountCents: 5000, count: `1 × ${eurosInvoice(5000)}` },
      { description: 'Online', quantity: 1, unitCents: 5500, amountCents: 5500, count: `1 × ${eurosInvoice(5500)}` },
    ]);
  });

  it('prints the unit price beside a quantity above one when a line is one session', () => {
    expect(printedLines(invoice, { lines: 'session' }).map((l) => l.count)).toEqual(['1', '1', '1', '1']);
    const clinic = { lines: [{ description: 'Otros servicios', quantity: 7, unitCents: 4200, amountCents: 29_400 }] };
    for (const lines of ['modality', 'session'] as const) expect(printedLines(clinic, { lines })[0].count).toBe(`7 × ${eurosInvoice(4200)}`);
  });

  it('keeps one line per session with its date', () => {
    expect(printedLines(invoice, { lines: 'session' }).map((l) => l.description)).toEqual(['Online (02/11/2026)', 'Presencial (05/11/2026)', 'Online (09/11/2026)', 'Online (16/11/2026)']);
  });

  it('never changes the total', () => {
    for (const lines of ['modality', 'session'] as const) {
      expect(printedLines(invoice, { lines }).reduce((s, l) => s + l.amountCents, 0)).toBe(22_500);
    }
  });

  it('prints informes as their own line, grouped by price with their unit price, or one per informe with its date', () => {
    const withInformes = { lines: [...invoice.lines, line('Informe psicológico', '2026-11-20', 12_000), line('Informe psicológico', '2026-11-27', 12_000), line('Informe psicológico', '2026-11-28', 15_000)] };
    expect(printedLines(withInformes, { lines: 'modality' }).slice(3).map((l) => [l.description, l.count, l.amountCents])).toEqual([
      ['Informe psicológico', `2 × ${eurosInvoice(12_000)}`, 24_000],
      ['Informe psicológico', `1 × ${eurosInvoice(15_000)}`, 15_000],
    ]);
    expect(printedLines(withInformes, { lines: 'session' }).slice(4).map((l) => [l.description, l.count])).toEqual([
      ['Informe psicológico (20/11/2026)', '1'],
      ['Informe psicológico (27/11/2026)', '1'],
      ['Informe psicológico (28/11/2026)', '1'],
    ]);
  });
});

describe('placeLine', () => {
  it('writes postcode, city and province as her template does, leaving out what is missing', () => {
    expect(placeLine({ postalCode: '30007', city: 'Murcia', province: 'Murcia' })).toBe('30007 Murcia (Murcia)');
    expect(placeLine({ postalCode: '30007', province: 'Murcia' })).toBe('30007 Murcia');
    expect(placeLine({ city: 'Cartagena' })).toBe('Cartagena');
    expect(placeLine({})).toBe('');
  });
});

/** Each image the PDF draws, with its soft mask (its transparency), as raw 8-bit samples. */
async function imagesOf(bytes: Uint8Array): Promise<{ width: number; height: number; rgb: Uint8Array; alpha: Uint8Array | null }[]> {
  const doc = await PDFDocument.load(bytes);
  const streams = new Map(doc.context.enumerateIndirectObjects().flatMap(([ref, object]) => (object instanceof PDFRawStream ? [[ref.toString(), object]] : [])));
  return [...streams.values()]
    .filter((s) => s.dict.get(PDFName.of('Subtype')) === PDFName.of('Image') && s.dict.get(PDFName.of('ColorSpace')) === PDFName.of('DeviceRGB'))
    .map((s) => {
      const mask = s.dict.get(PDFName.of('SMask'));
      const size = (key: string) => Number(s.dict.get(PDFName.of(key))!.toString());
      return {
        width: size('Width'),
        height: size('Height'),
        rgb: unzlibSync(s.contents),
        alpha: mask ? unzlibSync(streams.get(mask.toString())!.contents) : null,
      };
    });
}

describe('the document of the person billed', () => {
  it('prints a foreign document named, with its country, where a DNI prints alone', async () => {
    const passport = { ...lucia, billTo: { ...lucia.billTo, taxId: 'AB1234567', foreignId: { type: '03' as const, country: 'FR' } } };
    const lines = await textOf(await render(passport));
    expect(lines).toContain('Pasaporte AB1234567 (Francia)');
    expect(lines).not.toContain('11111111H');
    expect(await textOf(await render(lucia))).toContain('11111111H');
  });
});

describe('her logo on the invoice', () => {
  it('prints clean: no light fringe round its letters and no stray specks of the page it was cut from', async () => {
    const [logo] = await imagesOf(await render(lucia));
    const { width, height, rgb, alpha } = logo;
    expect(alpha).not.toBeNull();
    // A light pixel drawn fully opaque is a halo on paper and on any colour behind it.
    const opaqueLight = Array.from({ length: width * height }, (_, p) => p).filter((p) => alpha![p] === 255 && Math.min(rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2]) > 200);
    expect(opaqueLight.length).toBe(0);
    // Every visible patch holds solid ink: a patch of faint pixels alone is a speck.
    const seen = new Uint8Array(width * height);
    let specks = 0;
    for (let start = 0; start < width * height; start++) {
      if (!alpha![start] || seen[start]) continue;
      let solid = false;
      const stack = [start];
      seen[start] = 1;
      while (stack.length) {
        const p = stack.pop()!;
        solid ||= alpha![p] === 255;
        const x = p % width;
        const y = (p - x) / width;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const q = (y + dy) * width + x + dx;
            if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height && alpha![q] && !seen[q]) {
              seen[q] = 1;
              stack.push(q);
            }
          }
      }
      if (!solid) specks++;
    }
    expect(specks).toBe(0);
  });
});
