import { parseInvoiceNumber } from '../../domain/numbering';
import type { Numbering } from '../../domain/types';
import { numberingPreview, numberingYear } from '../ajustes/numberingCheck';

// The first-sign-in wizard's reading of what she types: her last invoice number as she writes it, and her address.

/**
 * Her series from the last number she issued (domain/numbering.ts parseInvoiceNumber: "26-077" is a two-digit year, a
 * hyphen and three digits, starting again each year), and the numbers the panel prints next. Null until it reads.
 */
export function numberingFor(text: string, today: Date): { numbering: Numbering; next: string; january: string | null } | null {
  const numbering = parseInvoiceNumber(text, today);
  return numbering && { numbering, ...numberingPreview(numbering, numberingYear(numbering, today)) };
}

export interface AddressParts {
  street: string;
  postalCode: string;
  city: string;
}

/** Her fiscal address is one line on the invoice: "Calle Mayor 3, 30001 Murcia". */
export const joinAddress = ({ street, postalCode, city }: AddressParts): string =>
  [street.trim(), [postalCode.trim(), city.trim()].filter(Boolean).join(' ')].filter(Boolean).join(', ');

/** The parts of an address written as joinAddress writes it; anything else stays whole in `street`. */
export function splitAddress(address: string): AddressParts {
  const match = /^(.*),\s*(\d{5})\s+(.+)$/.exec(address.trim());
  return match ? { street: match[1].trim(), postalCode: match[2], city: match[3].trim() } : { street: address.trim(), postalCode: '', city: '' };
}
