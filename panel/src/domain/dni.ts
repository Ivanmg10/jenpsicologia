const letters = 'TRWAGMYFPDXBNJZSQVHLCKE';

/** A Spanish DNI (8 digits and its check letter) or NIE (X, Y or Z, 7 digits and its check letter). */
export function spanishDniIsValid(value: string): boolean {
  const match = /^([XYZ]\d{7}|\d{8})([A-Z])$/.exec(value.replace(/[\s.-]/g, '').toUpperCase());
  if (!match) return false;
  const digits = match[1].replace(/^[XYZ]/, (prefix) => String('XYZ'.indexOf(prefix)));
  return letters[Number(digits) % 23] === match[2];
}
