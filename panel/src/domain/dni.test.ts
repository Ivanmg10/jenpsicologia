import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { spanishDniIsValid, spanishNifIsValid } from './dni';

describe('spanishNifIsValid', () => {
  it("accepts a person's DNI or NIE and an entity's NIF with its check character", () => {
    for (const id of ['11111111H', 'X0000000T', 'B12345674', 'b-1234567-4', 'Q2826000H', 'B00000000', 'G12345674', 'G1234567D']) {
      expect(spanishNifIsValid(id), id).toBe(true);
    }
  });

  it('rejects a wrong check character, the wrong kind of one for the entity, or another shape', () => {
    for (const id of ['B12345675', 'B1234567D', 'Q2826000I', 'Q28260008', 'I1234567A', '11111111J', '[NIF PRODUCTOR]', '']) {
      expect(spanishNifIsValid(id), id).toBe(false);
    }
  });
});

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
