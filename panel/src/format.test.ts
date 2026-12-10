import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { dateLong, euroFormat, euros, eurosInvoice, monthLong, dayMonthShort } from './format';

// Intl puts a no-break space before the euro sign.
const plain = (text: string) => text.replaceAll('\u00a0', ' ');

describe('euros', () => {
  it('groups thousands from four digits, as Spanish invoices do', () => {
    expect(plain(euros(145_500))).toBe('1.455 €');
    expect(plain(euros(4_500))).toBe('45 €');
    expect(plain(euros(4_550))).toBe('45,50 €');
    expect(plain(euros(124_950))).toBe('1.249,50 €');
    expect(plain(euros(-28_260))).toBe('-282,60 €');
    expect(plain(euros(123_456_700))).toBe('1.234.567 €');
  });

  it('always shows two decimals on invoices', () => {
    expect(plain(eurosInvoice(120_000))).toBe('1.200,00 €');
    expect(plain(eurosInvoice(6_000))).toBe('60,00 €');
    expect(plain(eurosInvoice(12_345_678))).toBe('123.456,78 €');
  });

  it('writes the same text through the de-DE fallback of engines without useGrouping "always"', () => {
    const options = { minimumFractionDigits: 2 };
    const spanish = euroFormat(options, 'es-ES');
    const fallback = euroFormat(options, 'de-DE');
    fc.assert(fc.property(fc.nat(100_000_000), (cents) => fallback.format(cents / 100) === spanish.format(cents / 100)));
  });
});

it('names a month without "de"', () => {
  expect(monthLong('2026-11')).toBe('noviembre 2026');
  expect(monthLong('2027-01')).toBe('enero 2027');
});

it('writes a whole date with its month in words', () => {
  expect(dateLong('2025-03-04')).toBe('4 de marzo de 2025');
  expect(dateLong('2026-12-31')).toBe('31 de diciembre de 2026');
});

describe('dayMonthShort', () => {
  it('adds the month to a short day, for a day outside the month on screen', () => {
    expect(dayMonthShort('2026-12-28')).toBe('lun 28 dic');
    expect(dayMonthShort('2026-11-02')).toBe('lun 2 nov');
  });
});
