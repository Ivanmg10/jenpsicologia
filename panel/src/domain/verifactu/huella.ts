import { invoiceIdOf } from './fields';
import type { Encadenamiento, Unhashed, VerifactuRecord, VerifactuState } from './types';

// The record fingerprint (huella) and the chain it builds. Source: AEAT, "Detalle de las especificaciones técnicas para
// generación de la huella o hash de los registros de facturación", v0.1.2 (27/08/2024), sections 2, 3 and 5.

/**
 * The text the fingerprint is taken over (section 3): name=value pairs joined by '&', in this order, each value as it
 * stands in the XML with its outer spaces trimmed; the previous record's Huella is empty on the first record.
 */
export function huellaInput(record: Unhashed | VerifactuRecord): string {
  const anterior = 'RegistroAnterior' in record.Encadenamiento ? record.Encadenamiento.RegistroAnterior.Huella : '';
  const fields: [string, string][] =
    record.tipo === 'alta'
      ? [
          ['IDEmisorFactura', record.IDFactura.IDEmisorFactura],
          ['NumSerieFactura', record.IDFactura.NumSerieFactura],
          ['FechaExpedicionFactura', record.IDFactura.FechaExpedicionFactura],
          ['TipoFactura', record.TipoFactura],
          ['CuotaTotal', record.CuotaTotal],
          ['ImporteTotal', record.ImporteTotal],
          ['Huella', anterior],
          ['FechaHoraHusoGenRegistro', record.FechaHoraHusoGenRegistro],
        ]
      : [
          ['IDEmisorFacturaAnulada', record.IDFactura.IDEmisorFacturaAnulada],
          ['NumSerieFacturaAnulada', record.IDFactura.NumSerieFacturaAnulada],
          ['FechaExpedicionFacturaAnulada', record.IDFactura.FechaExpedicionFacturaAnulada],
          ['Huella', anterior],
          ['FechaHoraHusoGenRegistro', record.FechaHoraHusoGenRegistro],
        ];
  return fields.map(([name, value]) => `${name}=${value.trim()}`).join('&');
}

/** SHA-256 (the only algorithm in lista L12, section 2) of the UTF-8 bytes, as 64 upper-case hex characters (section 5). */
export async function sha256Hex(text: string): Promise<string> {
  // Web Crypto exists only in secure contexts: https, or localhost while developing.
  if (!globalThis.crypto?.subtle) throw new Error('VeriFactu necesita una conexión segura (https).');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export const huella = (record: Unhashed | VerifactuRecord): Promise<string> => sha256Hex(huellaInput(record));

/** Encadenamiento for the record after `previous`: PrimerRegistro "S" when there is none (DR v1.0, sheet 2). */
export function chainAfter(previous: VerifactuRecord | undefined): Encadenamiento {
  return previous ? { RegistroAnterior: { ...invoiceIdOf(previous), Huella: previous.Huella } } : { PrimerRegistro: 'S' };
}

const linkFields = ['IDEmisorFactura', 'NumSerieFactura', 'FechaExpedicionFactura', 'Huella'] as const;
const sameLink = (a: Encadenamiento, b: Encadenamiento): boolean =>
  'RegistroAnterior' in a
    ? 'RegistroAnterior' in b && linkFields.every((field) => a.RegistroAnterior[field] === b.RegistroAnterior[field])
    : !('RegistroAnterior' in b) && a.PrimerRegistro === b.PrimerRegistro;

export type ChainCheck =
  | { ok: true; count: number }
  /** huella: a record's content no longer matches its fingerprint; link: it does not point at the record before it;
   *  last: the stored last hash is not the last record's (a record was removed from the end). */
  | { ok: false; index: number; reason: 'huella' | 'link' | 'last' };

/** Recomputes every fingerprint and link, oldest first, and stops at the first record that does not hold. */
export async function verifyChain({ records, lastHash }: Pick<VerifactuState, 'records' | 'lastHash'>): Promise<ChainCheck> {
  for (const [index, record] of records.entries()) {
    if ((await huella(record)) !== record.Huella) return { ok: false, index, reason: 'huella' };
    if (!sameLink(record.Encadenamiento, chainAfter(records[index - 1]))) return { ok: false, index, reason: 'link' };
  }
  if ((records.at(-1)?.Huella ?? null) !== lastHash) return { ok: false, index: records.length, reason: 'last' };
  return { ok: true, count: records.length };
}
