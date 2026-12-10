import type { InvoiceVerifactu } from '../types';
import type { IDFactura } from './types';

// The tax QR printed on each invoice. Source: AEAT, "Detalle de las especificaciones técnicas del código QR de la
// factura y de la URL del servicio de cotejo", v0.5.0 (10/12/2025), sections 3 to 6; Orden HAC/1177/2024 arts. 20-21.

/** Section 5.1: the check service for invoices from a VERI*FACTU system, in the AEAT's test portal and in production. */
const QR_SERVICE: Record<'test' | 'production', string> = {
  test: 'https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR',
  production: 'https://www2.agenciatributaria.gob.es/wlpl/TIKE-CONT/ValidarQR',
};

/**
 * Section 6: exactly the four parameters nif, numserie, fecha (dd-mm-aaaa) and importe (point before the decimals), each
 * URL-encoded as UTF-8 (section 4). `importe` is the record's ImporteTotal, so the QR and the record never disagree.
 */
export function verifactuQrUrl(id: IDFactura, importeTotal: string, service: keyof typeof QR_SERVICE): string {
  const params: [string, string][] = [
    ['nif', id.IDEmisorFactura],
    ['numserie', id.NumSerieFactura],
    ['fecha', id.FechaExpedicionFactura],
    ['importe', importeTotal],
  ];
  return `${QR_SERVICE[service]}?${params.map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join('&')}`;
}

/**
 * The URL an issued invoice prints as its tax QR, or null: only once sending to the AEAT is active (production). A
 * record kept to send later ('recorded') or a test record never prints one, so a pre-production QR cannot reach paper.
 */
export function printedQrUrl(verifactu: InvoiceVerifactu | undefined): string | null {
  if (!verifactu?.qrUrl || verifactu.status === 'recorded' || verifactu.status === 'test') return null;
  return verifactu.qrUrl;
}

/** Pixels across the printed square: 40 mm at 600 dpi, sharp on any office printer. */
export const QR_PRINT_PIXELS = 945;
/** ISO/IEC 18004 quiet zone, inside the image: printed at 40 x 40 mm the code itself still measures over 30 mm. */
export const QR_QUIET_MODULES = 4;

/**
 * PNG data URL of the QR for an invoice's VeriFactu URL, error correction level M (Orden art. 21.1), to print at
 * 40 x 40 mm. Each module is a whole number of pixels so the edges stay crisp when scaled for print.
 */
export async function verifactuQrDataUrl(url: string): Promise<string> {
  const QRCode = await import('qrcode');
  const options = { errorCorrectionLevel: 'M', margin: QR_QUIET_MODULES } as const;
  const modules = QRCode.create(url, options).modules.size + 2 * QR_QUIET_MODULES;
  return QRCode.toDataURL(url, { ...options, type: 'image/png', scale: Math.ceil(QR_PRINT_PIXELS / modules) });
}
