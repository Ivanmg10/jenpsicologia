import { spanishDniIsValid } from './dni';
import type { ForeignId } from './types';

// The document that identifies the person billed: a Spanish DNI or NIE, or, for someone without one, another document
// with the country that issued it. The invoice prints which it is, and its VeriFactu record carries a foreign one in
// IDOtro (CodigoPais, IDType, ID) instead of NIF: SuministroInformacion.xsd (AEAT, tikeV1.0) PersonaFisicaJuridicaType,
// IDOtroType and lista L7, and Validaciones v1.2.2 section 3.1.3.13.

/** Lista L7 without 07 ("no censado", only for a Spanish NIF the AEAT does not know), in her words. */
export const foreignIdTypes: { type: ForeignId['type']; label: string; printed: string }[] = [
  { type: '03', label: 'Pasaporte', printed: 'Pasaporte' },
  { type: '04', label: 'Documento de identidad de su país', printed: 'Documento de identidad' },
  { type: '05', label: 'Certificado de residencia', printed: 'Certificado de residencia' },
  { type: '02', label: 'NIF-IVA (número de IVA europeo)', printed: 'NIF-IVA' },
  { type: '06', label: 'Otro documento', printed: 'Documento' },
];

/** CountryType2 (ISO 3166-1 alpha-2) as SuministroInformacion.xsd lists it, without its codes that name no country. */
const countryCodes = `
  AF AL DE AD AO AI AQ AG SA DZ AR AM AW AU AT AZ BS BH BD BB BE BZ BJ BM BY BO BA BW BV BR BN BG BF BI BT CV
  KY KH CM CA CF CC CO KM CG CD CK KP KR CI CR HR CU TD CZ CL CN CY CW DK DM DO EC EG AE ER SK SI ES US EE ET
  FO PH FI FJ FR GA GM GE GS GH GI GD GR GL GU GT GG GN GQ GW GY HT HM HN HK HU IN ID IR IQ IE IM IS IL IT JM
  JP JE JO KZ KE KG KI KW LA LS LV LB LR LY LI LT LU MO MK MG MY MW MV ML MT FK MP MA MH MU MR YT UM MX FM MD
  MC MN ME MS MZ MM NA NR CX NP NI NE NG NU NF NO NC NZ IO OM NL BQ PK PW PA PG PY PE PN PF PL PT PR QA GB RW
  RO RU RE SB SV WS AS KN SM SX PM VC SH LC ST SN RS SC SL SG SY SO LK SZ ZA SD SS SE CH SR TH TW TZ TJ PS TF
  TL TG TK TO TT TN TC TM TR TV UA UG UY UZ VU VA VE VN VG VI WF YE DJ ZM ZW
`.trim().split(/\s+/);

const regionNames = new Intl.DisplayNames(['es'], { type: 'region' });
/** "Francia" for FR. */
export const countryName = (code: string): string => regionNames.of(code) ?? code;

/** Every country a document may come from, by its Spanish name. */
export const countries: { code: string; name: string }[] = countryCodes.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name, 'es'));

/**
 * The NIF-IVA of each member state: its prefix and the shape of the number after it (Validaciones v1.2.2, note (1),
 * "Estructura NIF-IVA"). Greece writes EL, not its ISO code GR; Northern Ireland XI, its numbers issued since February
 * 2021 (the United Kingdom's own GB ones are no NIF-IVA after Brexit).
 */
const vatNumbers: Record<string, { prefix: string; number: RegExp }> = {
  DE: { prefix: 'DE', number: /^\d{9}$/ },
  AT: { prefix: 'AT', number: /^[0-9A-Z]{9}$/ },
  BE: { prefix: 'BE', number: /^\d{10}$/ },
  CY: { prefix: 'CY', number: /^[0-9A-Z]{9}$/ },
  CZ: { prefix: 'CZ', number: /^\d{8,10}$/ },
  HR: { prefix: 'HR', number: /^\d{11}$/ },
  DK: { prefix: 'DK', number: /^\d{8}$/ },
  SK: { prefix: 'SK', number: /^\d{10}$/ },
  SI: { prefix: 'SI', number: /^\d{8}$/ },
  EE: { prefix: 'EE', number: /^\d{9}$/ },
  FI: { prefix: 'FI', number: /^\d{8}$/ },
  FR: { prefix: 'FR', number: /^[0-9A-Z]{11}$/ },
  GR: { prefix: 'EL', number: /^\d{9}$/ },
  GB: { prefix: 'XI', number: /^([0-9A-Z]{5}|[0-9A-Z]{9}|[0-9A-Z]{12})$/ },
  NL: { prefix: 'NL', number: /^[0-9A-Z]{12}$/ },
  HU: { prefix: 'HU', number: /^\d{8}$/ },
  IT: { prefix: 'IT', number: /^\d{11}$/ },
  IE: { prefix: 'IE', number: /^[0-9A-Z]{8,9}$/ },
  LV: { prefix: 'LV', number: /^\d{11}$/ },
  LT: { prefix: 'LT', number: /^(\d{9}|\d{12})$/ },
  LU: { prefix: 'LU', number: /^\d{8}$/ },
  MT: { prefix: 'MT', number: /^\d{8}$/ },
  PL: { prefix: 'PL', number: /^\d{10}$/ },
  PT: { prefix: 'PT', number: /^\d{9}$/ },
  SE: { prefix: 'SE', number: /^\d{12}$/ },
  BG: { prefix: 'BG', number: /^\d{9,10}$/ },
  RO: { prefix: 'RO', number: /^[1-9]\d{1,9}$/ },
};

/** Why a NIF-IVA does not fit the country chosen (its prefix and shape), or null. */
function vatProblem(id: string, country: string): string | null {
  const vat = vatNumbers[country];
  if (!id.startsWith(vat.prefix)) return `El NIF-IVA de ${countryName(country)} empieza por ${vat.prefix}`;
  return vat.number.test(id.slice(2)) ? null : `Revisa el NIF-IVA: no tiene la forma de los de ${countryName(country)}`;
}

/**
 * A document number as it is stored and sent: upper case without spaces; a DNI, NIE or NIF-IVA also without the dots
 * and hyphens people type, which are not part of them.
 */
export function normalizeId(value: string, foreignId: ForeignId | undefined): string {
  const upper = value.toUpperCase().replace(/\s/g, '');
  return !foreignId || foreignId.type === '02' ? upper.replace(/[.-]/g, '') : upper;
}

/**
 * Why a document cannot identify the person billed, or null. A DNI or NIE needs its check letter; another document its
 * country (one the AEAT lists), at most 20 characters (TextMax20Type), and, from Spain, only a passport (Validaciones
 * 3.1.3.13: CodigoPais ES goes with IDType 03). A NIF-IVA has its member state's prefix and shape (vatNumbers).
 */
export function idProblem(value: string, foreignId: ForeignId | undefined): string | null {
  const id = normalizeId(value, foreignId);
  if (!foreignId) return spanishDniIsValid(id) ? null : 'DNI o NIE no válido: revisa la letra';
  const kind = foreignIdProblem(foreignId);
  if (kind) return kind;
  if (!id) return 'Escribe el número';
  if (id.length > 20) return 'Como mucho 20 caracteres';
  return foreignId.type === '02' ? vatProblem(id, foreignId.country) : null;
}

/** Why a document's kind and country cannot go together, before its number is known (idProblem), or null. */
export function foreignIdProblem({ type, country }: ForeignId): string | null {
  if (!countryCodes.includes(country)) return 'Elige el país que lo expidió';
  if (country === 'ES' && type !== '03') return 'De España, elige DNI o NIE, o pasaporte';
  if (type === '02' && !vatNumbers[country]) return `${countryName(country)} no da NIF-IVA europeo: elige otro documento`;
  return null;
}

/** The document as the invoice prints it: a DNI or NIE alone, as always; another one named, with its country. */
export function idText(value: string, foreignId: ForeignId | undefined): string {
  if (!foreignId) return value;
  const { printed } = foreignIdTypes.find((t) => t.type === foreignId.type)!;
  return foreignId.type === '02' ? `${printed} ${value}` : `${printed} ${value} (${countryName(foreignId.country)})`;
}
