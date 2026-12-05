import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { invoiceOf, sampleInvoices } from '../../documents/fixtures';
import { buildRectification } from '../../domain/rectify';
import type { Invoice, Settings } from '../../domain/types';
import { euros } from '../../format';
import { sampleSettings } from '../../sample';
import { InvoiceTable } from './InvoiceTable';

// November of the design data issued (2026-108 to 2026-118), then Lucía's invoice corrected the same month.

const last = sampleInvoices.at(-1)!;
const settings: Settings = { ...sampleSettings, numbering: { ...sampleSettings.numbering, last: { year: last.year, sequence: last.sequence } } };
const lucia = invoiceOf('lucia');
const lines = lucia.lines.map((l, i) => (i === 0 ? { ...l, unitCents: l.unitCents - 1000 } : { ...l }));
const rectificativa = buildRectification(lucia, { billTo: { ...lucia.billTo }, lines, retentionPercent: 0 }, 'amount', sampleInvoices, settings, '2026-11-30');
const november: Invoice[] = [...sampleInvoices, rectificativa];

const render = (list: Invoice[], all = list) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <InvoiceTable invoices={list} patients={new Map()} sessions={new Map()} discreet={false} busy={null} onDownload={() => {}} all={all} />
    </MemoryRouter>,
  );
const footer = (html: string) => html.slice(html.indexOf('<tfoot>')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('InvoiceTable', () => {
  it('counts in its footer every invoice it lists, and says which one a rectificativa replaced', () => {
    const html = render(november);
    const rows = html.slice(html.indexOf('<tbody>'), html.indexOf('</tbody>')).match(/<tr /g)?.length;
    expect(rows).toBe(12);
    expect(footer(html)).toContain('12 facturas · 1 rectificada, no suma');
    // The total counts each sale once: the rectificativa, not the invoice it replaced.
    const standing = november.filter((i) => i !== lucia).reduce((sum, i) => sum + i.totalCents, 0);
    expect(footer(html)).toContain(euros(standing).replace(/\s/g, ' '));
  });

  it('says only how many it lists while none is replaced', () => {
    expect(footer(render(sampleInvoices))).toContain('11 facturas');
    expect(footer(render(sampleInvoices))).not.toContain('rectificada');
  });
});
