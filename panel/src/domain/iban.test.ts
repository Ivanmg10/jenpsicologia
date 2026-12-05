import { describe, expect, it } from 'vitest';
import { formatIban, ibanIsValid, normalIban } from './iban';

describe('IBAN', () => {
  it('accepts valid accounts however she spaces them', () => {
    expect(ibanIsValid('ES91 2100 0418 4502 0005 1332')).toBe(true);
    expect(ibanIsValid('es9121000418450200051332')).toBe(true);
    expect(ibanIsValid('GB82 WEST 1234 5698 7654 32')).toBe(true);
  });

  it('refuses a wrong check digit, a short Spanish account and stray characters', () => {
    expect(ibanIsValid('ES92 2100 0418 4502 0005 1332')).toBe(false);
    expect(ibanIsValid('ES91 2100 0418 4502 0005 133')).toBe(false);
    expect(ibanIsValid('ES91 2100 0418 4502 0005 133!')).toBe(false);
    expect(ibanIsValid('')).toBe(false);
  });

  it('prints in groups of four', () => {
    expect(formatIban('es9121000418450200051332')).toBe('ES91 2100 0418 4502 0005 1332');
    expect(formatIban('ES91 2100 0418 4502 0005 1332')).toBe('ES91 2100 0418 4502 0005 1332');
    expect(formatIban('GB82WEST12345698765432')).toBe('GB82 WEST 1234 5698 7654 32');
    expect(normalIban(' es91-2100 ')).toBe('ES912100');
  });
});
