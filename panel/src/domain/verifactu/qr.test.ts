import QRCode from 'qrcode';
import { describe, expect, it } from 'vitest';
import { QR_PRINT_PIXELS, QR_QUIET_MODULES, verifactuQrDataUrl, verifactuQrUrl } from './qr';

// Examples from AEAT "Detalle de las especificaciones técnicas del código QR de la factura" v0.5.0, sections 4 and 8.
const id = (NumSerieFactura: string, FechaExpedicionFactura: string) => ({ IDEmisorFactura: '89890001K', NumSerieFactura, FechaExpedicionFactura });

describe('verifactuQrUrl', () => {
  it('URL-encodes the parameters (section 4 example)', () => {
    expect(verifactuQrUrl(id('12345678&G33', '01-01-2024'), '241.4', 'test')).toBe(
      'https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR?nif=89890001K&numserie=12345678%26G33&fecha=01-01-2024&importe=241.4',
    );
  });

  it('uses the test portal in test mode and the production service in production (sections 8.1 and 8.3)', () => {
    expect(verifactuQrUrl(id('12345678-G33', '01-09-2024'), '241.4', 'test')).toBe(
      'https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR?nif=89890001K&numserie=12345678-G33&fecha=01-09-2024&importe=241.4',
    );
    expect(verifactuQrUrl(id('12345678-G33', '01-09-2024'), '241.4', 'production')).toBe(
      'https://www2.agenciatributaria.gob.es/wlpl/TIKE-CONT/ValidarQR?nif=89890001K&numserie=12345678-G33&fecha=01-09-2024&importe=241.4',
    );
  });

  it('carries exactly the four parameters, never formato (section 7)', () => {
    const url = new URL(verifactuQrUrl(id('2026-108', '30-11-2026'), '120.00', 'test'));
    expect([...url.searchParams.keys()]).toEqual(['nif', 'numserie', 'fecha', 'importe']);
  });
});

/** Width and height from a PNG data URL's IHDR chunk. */
function pngSize(dataUrl: string): { width: number; height: number } {
  const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe('verifactuQrDataUrl', () => {
  const url = verifactuQrUrl(id('2026-108', '30-11-2026'), '120.00', 'test');

  it('renders a square PNG at level M, whole pixels per module, at least 600 dpi across 40 mm', async () => {
    const atM = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules.size + 2 * QR_QUIET_MODULES;
    const atL = QRCode.create(url, { errorCorrectionLevel: 'L' }).modules.size + 2 * QR_QUIET_MODULES;
    expect(atL).not.toBe(atM); // so the size below proves level M was used
    const dataUrl = await verifactuQrDataUrl(url);
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    const { width, height } = pngSize(dataUrl);
    expect(height).toBe(width);
    expect(width % atM).toBe(0);
    expect(width).toBeGreaterThanOrEqual(QR_PRINT_PIXELS);
    expect(width / atM).toBe(Math.ceil(QR_PRINT_PIXELS / atM));
  });

  it('keeps the code itself between 30 and 40 mm when the image is printed at 40 mm (Orden art. 21.1)', () => {
    const symbol = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules.size;
    const codeMm = (40 * symbol) / (symbol + 2 * QR_QUIET_MODULES);
    expect(codeMm).toBeGreaterThanOrEqual(30);
    expect(codeMm).toBeLessThanOrEqual(40);
  });
});
