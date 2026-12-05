import fc from 'fast-check';
import { herClinicLines } from './clinic';
import { describe, expect, it } from 'vitest';
import { advanceNumbering, advanceSeries, formatInvoiceNumber, nextSequence, parseInvoiceNumber, rectificationFor, seriesNumbering } from './numbering';
import type { Clinic, Invoice, Numbering, Settings } from './types';

const hers: Numbering = { prefix: '', includeYear: true, shortYear: true, digits: 3, yearlyReset: true, last: { year: 2026, sequence: 77 } };
const full: Numbering = { ...hers, shortYear: false, last: { year: 2026, sequence: 107 } };
const today = new Date(2026, 10, 24);

describe('formatInvoiceNumber', () => {
  it('prints prefix, year and zero-padded digits', () => {
    expect(formatInvoiceNumber(full, 108, 2026)).toBe('2026-108');
    expect(formatInvoiceNumber(full, 7, 2027)).toBe('2027-007');
    expect(formatInvoiceNumber({ ...full, prefix: 'F', includeYear: false, digits: 5 }, 42, 2026)).toBe('F00042');
    expect(formatInvoiceNumber({ ...full, prefix: 'EP-' }, 9, 2026)).toBe('EP-2026-009');
  });

  it('prints her format: two-digit year, hyphen, three digits', () => {
    expect(formatInvoiceNumber(hers, 78, 2026)).toBe('26-078');
    expect(formatInvoiceNumber(hers, 1, 2027)).toBe('27-001');
    expect(formatInvoiceNumber(hers, 5, 2100)).toBe('00-005');
    expect(formatInvoiceNumber({ ...hers, includeYear: false }, 78, 2026)).toBe('078');
  });

  it('never cuts a sequence wider than its digits', () => {
    expect(formatInvoiceNumber(full, 1000, 2026)).toBe('2026-1000');
  });
});

describe('nextSequence', () => {
  it('starts a fresh series at 1', () => {
    expect(nextSequence({ ...full, last: null }, 2026)).toBe(1);
  });

  it('continues within the year', () => {
    expect(nextSequence(full, 2026)).toBe(108);
    expect(nextSequence(hers, 2026)).toBe(78);
  });

  it('starts again in a new year only when the series resets yearly', () => {
    expect(nextSequence(full, 2027)).toBe(1);
    expect(nextSequence({ ...full, yearlyReset: false }, 2027)).toBe(108);
  });

  it('refuses a year before the last issued invoice', () => {
    expect(() => nextSequence(full, 2025)).toThrow(RangeError);
  });
});

describe('advanceNumbering', () => {
  it('moves the series to its last issued invoice', () => {
    expect(advanceNumbering(full, [{ year: 2026, sequence: 108 }, { year: 2026, sequence: 109 }]).last).toEqual({ year: 2026, sequence: 109 });
    expect(advanceNumbering(full, [])).toBe(full);
  });
});

describe('parseInvoiceNumber', () => {
  it('reads her last number into her series', () => {
    expect(parseInvoiceNumber('26-077', today)).toEqual(hers);
    expect(parseInvoiceNumber(' 26-077 ', today)).toEqual(hers);
  });

  it('reads the other formats', () => {
    expect(parseInvoiceNumber('2026-077', today)).toEqual({ prefix: '', includeYear: true, digits: 3, yearlyReset: true, last: { year: 2026, sequence: 77 } });
    expect(parseInvoiceNumber('F-2026-0077', today)).toEqual({ prefix: 'F-', includeYear: true, digits: 4, yearlyReset: true, last: { year: 2026, sequence: 77 } });
    expect(parseInvoiceNumber('077', today)).toEqual({ prefix: '', includeYear: false, digits: 3, yearlyReset: false, last: { year: 2026, sequence: 77 } });
    expect(parseInvoiceNumber('F2026-12', today)).toMatchObject({ prefix: 'F', includeYear: true, digits: 2, last: { year: 2026, sequence: 12 } });
  });

  it("takes last year's number in January", () => {
    expect(parseInvoiceNumber('26-112', new Date(2027, 0, 3))).toEqual({ ...hers, last: { year: 2026, sequence: 112 } });
  });

  it('keeps digits that cannot be a year in the prefix', () => {
    expect(parseInvoiceNumber('A12-077', today)).toMatchObject({ prefix: 'A12-', includeYear: false });
    expect(parseInvoiceNumber('19-077', today)).toMatchObject({ prefix: '19-', includeYear: false });
    expect(parseInvoiceNumber('1226-077', today)).toMatchObject({ prefix: '1226-', includeYear: false });
  });

  it('refuses text that does not end in a number she issued', () => {
    for (const text of ['', 'abc', '26-', '26-000', '0']) expect(parseInvoiceNumber(text, today), text).toBeNull();
  });
});

/** A series whose printed numbers cannot repeat: a yearly restart needs the year in the number. */
const series = fc
  .record({
    prefix: fc.constantFrom('', 'F', 'F-', 'EP-', 'C/'),
    includeYear: fc.boolean(),
    shortYear: fc.boolean(),
    digits: fc.integer({ min: 1, max: 5 }),
    yearlyReset: fc.boolean(),
  })
  .map((n): Numbering => ({ ...n, yearlyReset: n.yearlyReset && n.includeYear, last: null }));

describe('numbering properties', () => {
  it('is gapless, strictly increasing and never repeats a number, for any format, across years', () => {
    const years = fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 1, maxLength: 60 }).map((steps) => steps.reduce<number[]>((ys, step) => [...ys, (ys.at(-1) ?? 2026) + (step === 3 ? 1 : 0)], []));
    fc.assert(
      fc.property(series, years, (start, dates) => {
        let numbering = start;
        const issued: { year: number; sequence: number; number: string }[] = [];
        for (const year of dates) {
          const sequence = nextSequence(numbering, year);
          issued.push({ year, sequence, number: formatInvoiceNumber(numbering, sequence, year) });
          numbering = advanceNumbering(numbering, [{ year, sequence }]);
        }
        // Order within the series: by sequence, or by year then sequence when it starts again each year.
        const order = (i: { year: number; sequence: number }) => (start.yearlyReset ? i.year * 1e6 + i.sequence : i.sequence);
        issued.forEach((invoice, i) => {
          const before = issued[i - 1];
          const restart = start.yearlyReset && before && invoice.year > before.year;
          expect(invoice.sequence).toBe(before && !restart ? before.sequence + 1 : 1);
          if (before) expect(order(invoice)).toBeGreaterThan(order(before));
        });
        expect(new Set(issued.map((i) => i.number)).size).toBe(issued.length);
      }),
    );
  });

  it('reads back any number it prints, continuing the same series', () => {
    fc.assert(
      fc.property(series, fc.integer({ min: 1, max: 99_999 }), (n, sequence) => {
        const parsed = parseInvoiceNumber(formatInvoiceNumber(n, sequence, 2026), today);
        expect(parsed).not.toBeNull();
        const next = (s: Numbering) => formatInvoiceNumber(s, nextSequence(s, 2026), 2026);
        expect(next(parsed!)).toBe(next({ ...n, last: { year: 2026, sequence } }));
      }),
    );
  });
});

describe('advanceSeries', () => {
  const clinic = (numbering: Numbering | null): Clinic => ({ enabled: true, name: 'Clínica', taxId: null, lines: herClinicLines(), retentionPercent: 15, numbering });
  const base: Pick<Settings, 'numbering' | 'rectificationNumbering' | 'clinic'> = { numbering: hers, rectificationNumbering: rectificationFor(hers), clinic: clinic({ ...full, prefix: 'C', last: null }) };
  const invoiceOf = (settings: Parameters<typeof seriesNumbering>[0], series: Invoice['series'], year: number) => {
    const numbering = seriesNumbering(settings, series);
    const sequence = nextSequence(numbering, year);
    return { series, year, sequence, number: formatInvoiceNumber(numbering, sequence, year) };
  };

  it('numbers rectificativas in their own series, her format with R, from 1', () => {
    expect(rectificationFor(hers)).toEqual({ ...hers, prefix: 'R', last: null });
    expect(invoiceOf(base, 'rectification', 2026).number).toBe('R26-001');
    const after = advanceSeries(base, [invoiceOf(base, 'rectification', 2026)]);
    expect(after.rectificationNumbering?.last).toEqual({ year: 2026, sequence: 1 });
    expect(after.numbering).toBe(base.numbering);
    expect(after.clinic).toBe(base.clinic);
  });

  it('refuses an invoice that skips or repeats a number of its series, or a clinic series that does not exist', () => {
    const first = invoiceOf(base, 'general', 2026);
    expect(() => advanceSeries(base, [{ ...first, sequence: first.sequence + 1 }])).toThrow(first.number);
    expect(() => advanceSeries(base, [first, first])).toThrow();
    expect(() => advanceSeries({ ...base, clinic: clinic(null) }, [{ series: 'clinic', year: 2026, sequence: 1, number: 'C2026-001' }])).toThrow('serie propia');
  });

  it('keeps every series gapless and independent, whatever mix of general, clinic and rectification invoices is issued', () => {
    const series = fc.constantFrom<Invoice['series']>('general', 'clinic', 'rectification');
    const run = fc.array(fc.array(fc.record({ series, nextYear: fc.boolean() }), { minLength: 1, maxLength: 4 }), { maxLength: 25 });
    const start = fc.record({
      general: fc.constantFrom(hers, full, { ...full, yearlyReset: false, includeYear: false, prefix: 'F' }),
      rect: fc.constantFrom<Numbering>({ ...hers, prefix: 'R', last: { year: 2026, sequence: 3 } }, { ...full, prefix: 'RF-', last: null }, rectificationFor(full)),
      clinicOwn: fc.boolean(),
    });
    fc.assert(
      fc.property(start, run, ({ general, rect, clinicOwn }, batches) => {
        let settings = { numbering: general, rectificationNumbering: rect, clinic: clinic(clinicOwn ? { ...full, prefix: 'C', last: null } : null) };
        const initial = settings;
        let year = 2026;
        const issued: ReturnType<typeof invoiceOf>[] = [];
        for (const batch of batches) {
          const before = settings;
          const invoices: ReturnType<typeof invoiceOf>[] = [];
          for (const { series: wanted, nextYear } of batch) {
            if (nextYear) year += 1;
            // A clinic without its own series shares the general one, as buildClinicInvoice numbers it.
            const s = wanted === 'clinic' && !settings.clinic.numbering ? 'general' : wanted;
            invoices.push(invoiceOf(advanceSeries(before, invoices), s, year));
          }
          settings = advanceSeries(before, invoices);
          issued.push(...invoices);
          // A series no invoice of the batch used is left exactly as it was.
          if (!invoices.some((i) => i.series === 'general')) expect(settings.numbering).toBe(before.numbering);
          if (!invoices.some((i) => i.series === 'clinic')) expect(settings.clinic).toBe(before.clinic);
          if (!invoices.some((i) => i.series === 'rectification')) expect(settings.rectificationNumbering).toBe(before.rectificationNumbering);
        }
        expect(new Set(issued.map((i) => i.number)).size).toBe(issued.length);
        for (const s of ['general', 'clinic', 'rectification'] as const) {
          const mine = issued.filter((i) => i.series === s);
          if (!mine.length) continue;
          const numbering = seriesNumbering(initial, s);
          // Gapless: each one follows the last, starting at 1 only where a yearly series meets a new year.
          let last = numbering.last;
          for (const invoice of mine) {
            const restart = !last || (numbering.yearlyReset && invoice.year > last.year);
            expect(invoice.sequence).toBe(restart ? 1 : last!.sequence + 1);
            last = { year: invoice.year, sequence: invoice.sequence };
          }
          expect(seriesNumbering(settings, s).last).toEqual(last);
        }
      }),
    );
  });
});
