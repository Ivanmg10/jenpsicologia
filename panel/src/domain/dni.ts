const letters = 'TRWAGMYFPDXBNJZSQVHLCKE';

const entityLetters = 'JABCDEFGHI';

/**
 * A Spanish NIF: a person's DNI or NIE, or an entity's (its type letter, seven digits and a check character: a letter for
 * P, Q, R, S, N and W, a digit for A, B, E and H, either for the rest; Orden EHA/451/2008 and Real Decreto 1065/2007 art. 22).
 */
export function spanishNifIsValid(value: string): boolean {
  const nif = value.replace(/[\s.-]/g, '').toUpperCase();
  if (spanishDniIsValid(nif)) return true;
  const match = /^([ABCDEFGHJNPQRSUVW])(\d{7})([0-9A-J])$/.exec(nif);
  if (!match) return false;
  const sum = [...match[2]].reduce((total, digit, i) => {
    const n = Number(digit) * (i % 2 === 0 ? 2 : 1);
    return total + Math.floor(n / 10) + (n % 10);
  }, 0);
  const check = (10 - (sum % 10)) % 10;
  const [, type, , given] = match;
  if ('PQRSNW'.includes(type)) return given === entityLetters[check];
  if ('ABEH'.includes(type)) return given === String(check);
  return given === String(check) || given === entityLetters[check];
}

/** A Spanish DNI (8 digits and its check letter) or NIE (X, Y or Z, 7 digits and its check letter). */
export function spanishDniIsValid(value: string): boolean {
  const match = /^([XYZ]\d{7}|\d{8})([A-Z])$/.exec(value.replace(/[\s.-]/g, '').toUpperCase());
  if (!match) return false;
  const digits = match[1].replace(/^[XYZ]/, (prefix) => String('XYZ'.indexOf(prefix)));
  return letters[Number(digits) % 23] === match[2];
}
