// IBAN (ISO 13616): a country code, two check digits and the national account number, checked with mod 97.

/** What she typed without spaces or dashes, in capitals. */
export const normalIban = (text: string): string => text.replace(/[\s-]/g, '').toUpperCase();

/** A well-formed IBAN whose check digits match; a Spanish one has 24 characters. */
export function ibanIsValid(text: string): boolean {
  const iban = normalIban(text);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  if (iban.startsWith('ES') && iban.length !== 24) return false;
  // Country and check digits move to the end, letters become 10 to 35, and the number must leave 1 over 97.
  const digits = [...iban.slice(4), ...iban.slice(0, 4)].map((c) => parseInt(c, 36)).join('');
  let rest = 0;
  for (const digit of digits) rest = (rest * 10 + Number(digit)) % 97;
  return rest === 1;
}

/** Grouped in fours, as it is printed: "ES91 2100 0418 4502 0005 1332". */
export const formatIban = (text: string): string => normalIban(text).replace(/(.{4})(?=.)/g, '$1 ');
