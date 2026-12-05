import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { spanishDniIsValid } from './dni';

describe('spanishDniIsValid', () => {
  it('accepts a DNI or NIE with the right check letter', () => {
    for (const id of ['11111111H', '00000000T', '44444444A', '99999999R', 'X0000000T', 'Y0000000Z', 'Z0000000M']) {
      expect(spanishDniIsValid(id), id).toBe(true);
    }
  });

  it('ignores case, spaces, dots and hyphens', () => {
    expect(spanishDniIsValid(' 11.111.111-h ')).toBe(true);
    expect(spanishDniIsValid('x0000000t')).toBe(true);
  });

  it('rejects a wrong letter, a wrong length or another shape', () => {
    for (const id of ['11111111J', '1111111H', '111111111H', 'X00000000T', 'A0000000T', 'H11111111', '', '[NIF]']) {
      expect(spanishDniIsValid(id), id).toBe(false);
    }
  });

  it('accepts exactly one of the 23 letters for any eight digits', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 99_999_999 }), (n) => {
        const digits = String(n).padStart(8, '0');
        const valid = [...'TRWAGMYFPDXBNJZSQVHLCKE'].filter((letter) => spanishDniIsValid(digits + letter));
        expect(valid).toHaveLength(1);
      }),
    );
  });
});
