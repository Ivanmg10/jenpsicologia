import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { joinAddress, numberingFor, splitAddress } from './wizard';

const today = new Date(2026, 10, 24);

describe('numberingFor', () => {
  it('continues her format, 26-077, as 26-078, and starts 27-001 in January', () => {
    expect(numberingFor('26-077', today)).toEqual({
      numbering: { prefix: '', includeYear: true, shortYear: true, digits: 3, yearlyReset: true, last: { year: 2026, sequence: 77 } },
      next: '26-078',
      january: '27-001',
    });
  });

  it('continues four-digit years, prefixes and plain numbers exactly', () => {
    expect(numberingFor(' 2026-108 ', today)).toMatchObject({ next: '2026-109', january: '2027-001' });
    expect(numberingFor('F-26-009', today)).toMatchObject({ next: 'F-26-010', january: 'F-27-001' });
    expect(numberingFor('A-15', today)).toMatchObject({ next: 'A-16', january: null });
    expect(numberingFor('77', today)).toMatchObject({ next: '78', january: null });
  });

  it("starts the new year at 1 after last year's December invoice", () => {
    expect(numberingFor('25-140', today)?.next).toBe('26-001');
    expect(numberingFor('26-112', new Date(2027, 0, 3))?.next).toBe('27-001');
  });

  it('keeps a group that cannot be a year in the prefix, and needs a sequence', () => {
    expect(numberingFor('19-140', today)).toMatchObject({ numbering: { prefix: '19-', includeYear: false }, next: '19-141' });
    for (const text of ['', 'F-', '26-000']) expect(numberingFor(text, today), text).toBeNull();
  });

  it('prints next exactly the number after the one she typed, for any number in her series formats', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('', 'F', 'A-', 'FAC'),
        fc.constantFrom<2 | 4>(2, 4),
        fc.integer({ min: 1, max: 9998 }),
        fc.integer({ min: 1, max: 5 }),
        (prefix, yearDigits, sequence, width) => {
          const head = `${prefix}${String(2026).slice(-yearDigits)}-`;
          const read = numberingFor(`${head}${String(sequence).padStart(width, '0')}`, today)!;
          const digits = Math.max(width, String(sequence).length);
          expect(read.next).toBe(`${head}${String(sequence + 1).padStart(digits, '0')}`);
          expect(read.january).toBe(`${prefix}${String(2027).slice(-yearDigits)}-${'1'.padStart(digits, '0')}`);
        },
      ),
    );
  });
});

describe('address', () => {
  it('joins and splits her fiscal address', () => {
    const parts = { street: 'Calle Mayor 3', postalCode: '30001', city: 'Murcia' };
    expect(joinAddress(parts)).toBe('Calle Mayor 3, 30001 Murcia');
    expect(splitAddress(joinAddress(parts))).toEqual(parts);
    expect(splitAddress('Somewhere 1')).toEqual({ street: 'Somewhere 1', postalCode: '', city: '' });
    expect(joinAddress({ street: '', postalCode: '', city: '' })).toBe('');
  });
});
