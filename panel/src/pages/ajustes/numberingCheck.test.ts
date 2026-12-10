import fc from 'fast-check';
import { herClinicLines } from '../../domain/clinic';
import { describe, expect, it } from 'vitest';
import { formatInvoiceNumber, nextSequence, rectificationFor } from '../../domain/numbering';
import type { Invoice, Numbering } from '../../domain/types';
import { lastIssued, numberingPreview, numberingProblem, numberingYear, otherSeries, withNext, type IssuedNumber } from './numberingCheck';

const sample: Numbering = { prefix: '', includeYear: true, digits: 3, yearlyReset: true, last: { year: 2026, sequence: 107 } };
/** Issued numbers, read back as invoices of `series` (in this year, with the sequence they print). */
const as = (series: Invoice['series'], numbers: string[]): IssuedNumber[] => numbers.map((number) => ({ series, year: 2026, sequence: Number(/\d+$/.exec(number)![0]), number }));
const issued = as('general', Array.from({ length: 10 }, (_, i) => `2026-${String(98 + i).padStart(3, '0')}`)); // 2026-098 … 2026-107

describe('numbering builder', () => {
  it('previews the next number and January', () => {
    expect(numberingPreview(sample, 2026)).toEqual({ next: '2026-108', january: '2027-001' });
    expect(numberingPreview({ ...sample, shortYear: true, last: { year: 2026, sequence: 77 } }, 2026)).toEqual({ next: '26-078', january: '27-001' });
    expect(numberingPreview({ ...sample, yearlyReset: false, includeYear: false, prefix: 'F' }, 2026)).toEqual({ next: 'F108', january: null });
  });

  it('accepts the series as it stands', () => {
    expect(numberingProblem(sample, 2026, 'general', issued, [])).toBeNull();
  });

  it('blocks a next number at or below one issued', () => {
    expect(numberingProblem(withNext(sample, 107, 2026), 2026, 'general', issued, [])).toBe('Ya existe: usa 108 o más');
    expect(numberingProblem(withNext(sample, 1, 2026), 2026, 'general', issued, [])).toBe('Ya existe: usa 108 o más');
    expect(numberingProblem(withNext(sample, 108, 2026), 2026, 'general', issued, [])).toBeNull();
  });

  it('never starts a series with invoices again, however its numbers print', () => {
    expect(numberingProblem(withNext({ ...sample, prefix: 'B' }, 1, 2026), 2026, 'general', issued, [])).toBe('Ya existe: usa 108 o más');
    expect(numberingProblem(withNext({ ...sample, digits: 4 }, 1, 2026), 2026, 'general', issued, [])).toBe('Ya existe: usa 108 o más');
    // A new year starts again at 1 when the series says so, and continues when it does not.
    expect(numberingProblem({ ...sample, last: null }, 2027, 'general', issued, [])).toBeNull();
    expect(numberingProblem({ ...sample, yearlyReset: false, last: null }, 2027, 'general', issued, [])).toBe('Ya existe: usa 108 o más');
  });

  it('lets another series take a format once the numbers it prints can no longer match', () => {
    const short = { ...sample, shortYear: true, last: null };
    expect(numberingProblem(withNext(short, 1, 2026), 2026, 'clinic', issued, [])).toBeNull();
    const clinic = as('clinic', ['26-001', '26-002', '26-004']);
    expect(numberingProblem(withNext(short, 5, 2026), 2026, 'general', clinic, [])).toBeNull();
    expect(numberingProblem(withNext(short, 4, 2026), 2026, 'general', clinic, [])).toBe('Ya existe: usa 5 o más');
  });

  it('reads a series by place, not by how it prints: after 26-079, "0078" is 78 again', () => {
    const issued = [78, 79].map((sequence) => ({ series: 'general' as const, year: 2026, sequence, number: `26-0${sequence}` }));
    const stale: Numbering = { prefix: '', includeYear: true, shortYear: true, digits: 4, yearlyReset: true, last: { year: 2026, sequence: 77 } };
    expect(numberingProblem(stale, 2026, 'general', issued, [])).toBe('Ya existe: usa 80 o más');
    expect(numberingProblem({ ...stale, last: { year: 2026, sequence: 79 } }, 2026, 'general', issued, [])).toBeNull();
  });

  it('blocks a yearly restart without the year', () => {
    expect(numberingProblem({ ...sample, includeYear: false }, 2026, 'general', [], [])).toBe('Sin el año, empezar de 1 cada año repetiría números');
  });

  it('asks for a number while the field is empty', () => {
    expect(numberingProblem(withNext(sample, NaN, 2026), 2026, 'general', [], [])).toBe('Escribe un número');
    expect(numberingProblem(withNext(sample, 0, 2026), 2026, 'general', [], [])).toBe('Escribe un número');
  });

  it('keeps a second series apart from the first', () => {
    const clinic: Numbering = { ...sample, prefix: 'C', last: null };
    const general = [{ name: 'la serie general', numbering: sample }];
    expect(numberingProblem(clinic, 2026, 'clinic', issued, general)).toBeNull();
    expect(numberingProblem({ ...clinic, prefix: '' }, 2026, 'clinic', issued, general)).toBe('Ya existe: usa 108 o más');
    expect(numberingProblem({ ...clinic, prefix: '' }, 2026, 'clinic', [], general)).toBe('Usa un prefijo distinto al de la serie general');
    expect(numberingProblem({ ...clinic, prefix: '2026-', includeYear: false, yearlyReset: false }, 2026, 'clinic', [], general)).toBe(
      'Usa un prefijo distinto al de la serie general',
    );
  });

  it('keeps the rectificativas apart from the general and the clinic series, and they from it', () => {
    const settings = { numbering: sample, rectificationNumbering: rectificationFor(sample), clinic: { enabled: true, name: 'Clínica', taxId: null, lines: herClinicLines(), retentionPercent: 15, numbering: { ...sample, prefix: 'C', last: null } } };
    const rect = otherSeries(settings, 'general').find((o) => o.name === 'las rectificativas')!.numbering;
    expect(numberingPreview(rect, 2026).next).toBe('R2026-001');
    expect(otherSeries(settings, 'rectification').map((o) => o.name)).toEqual(['la serie general', 'la clínica']);
    expect(numberingProblem(rect, 2026, 'rectification', issued, otherSeries(settings, 'rectification'))).toBeNull();
    // Her rectificativas may not take the general series' or the clinic's prefix, nor the general one theirs.
    expect(numberingProblem({ ...rect, prefix: '' }, 2026, 'rectification', [], otherSeries(settings, 'rectification'))).toBe('Usa un prefijo distinto al de la serie general');
    expect(numberingProblem({ ...rect, prefix: 'C' }, 2026, 'rectification', [], otherSeries(settings, 'rectification'))).toBe('Usa un prefijo distinto al de la clínica');
    expect(numberingProblem({ ...sample, prefix: 'R' }, 2026, 'general', [], otherSeries(settings, 'general'))).toBe('Usa un prefijo distinto al de las rectificativas');
    // Never a number a rectificativa already took, whatever the series' saved state says.
    expect(numberingProblem(rect, 2026, 'rectification', as('rectification', ['R2026-001', 'R2026-002']), otherSeries(settings, 'rectification'))).toBe('Ya existe: usa 3 o más');
    // A clinic switched off or sharing the general series is no series of its own.
    expect(otherSeries({ ...settings, clinic: { ...settings.clinic, enabled: false } }, 'general').map((o) => o.name)).toEqual(['las rectificativas']);
    expect(otherSeries({ ...settings, clinic: { ...settings.clinic, numbering: null } }, 'general').map((o) => o.name)).toEqual(['las rectificativas']);
  });

  it('numbers in this year, or a later one the series already reached', () => {
    expect(numberingYear(sample, new Date(2026, 10, 23))).toBe(2026);
    expect(numberingYear(sample, new Date(2025, 0, 1))).toBe(2026);
  });

  it('shows the last issued number', () => {
    expect(lastIssued(sample, [], 'general')).toBe('2026-107');
    expect(lastIssued({ ...sample, last: null }, [], 'general')).toBeNull();
    const invoice = { series: 'general', number: '2026-108' } as Invoice;
    expect(lastIssued(sample, [invoice], 'general')).toBe('2026-108');
    expect(lastIssued(sample, [invoice], 'clinic')).toBe('2026-107');
    expect(lastIssued({ ...sample, prefix: 'R', last: null }, [invoice, { series: 'rectification', number: 'R2026-001' } as Invoice], 'rectification')).toBe('R2026-001');
  });

  it('never accepts a format that prints an issued number again', () => {
    const series = fc.record({
      prefix: fc.constantFrom('', 'F', 'C', '2026-'),
      includeYear: fc.boolean(),
      shortYear: fc.boolean(),
      digits: fc.integer({ min: 1, max: 5 }),
      yearlyReset: fc.boolean(),
    });
    fc.assert(
      fc.property(series, series, fc.integer({ min: 1, max: 200 }), fc.integer({ min: 1, max: 250 }), (old, format, issuedCount, next) => {
        const before: Numbering = { ...old, last: null };
        const numbers = Array.from({ length: issuedCount }, (_, i) => formatInvoiceNumber(before, i + 1, 2026));
        const after = withNext({ ...format, last: null }, next, 2026);
        if (numberingProblem(after, 2026, 'general', as('clinic', numbers), []) !== null) return true;
        // Accepted: none of the next 300 numbers it would print this year was issued.
        const first = nextSequence(after, 2026);
        return Array.from({ length: 300 }, (_, i) => formatInvoiceNumber(after, first + i, 2026)).every((n) => !numbers.includes(n));
      }),
    );
  });

  it('never accepts a next number that repeats a place its own series issued, in any format', () => {
    const series = fc.record({ prefix: fc.constantFrom('', 'F'), includeYear: fc.constant(true), shortYear: fc.boolean(), digits: fc.integer({ min: 1, max: 5 }), yearlyReset: fc.boolean() });
    fc.assert(
      fc.property(series, fc.integer({ min: 1, max: 200 }), fc.integer({ min: 1, max: 250 }), (format, issuedCount, next) => {
        const own: IssuedNumber[] = Array.from({ length: issuedCount }, (_, i) => ({ series: 'general', year: 2026, sequence: i + 1, number: String(i + 1) }));
        const accepted = numberingProblem(withNext({ ...format, last: null }, next, 2026), 2026, 'general', own, []) === null;
        return !accepted || next > issuedCount;
      }),
    );
  });
});
