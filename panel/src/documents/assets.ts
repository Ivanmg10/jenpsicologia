import rotulo from '../../../src/assets/eden-rotulo-transparente.png';
import type { InvoiceTemplate, TemplateFonts } from '../domain/types';
import figtreeRegular from './fonts/Figtree-Regular.ttf';
import figtreeSemiBold from './fonts/Figtree-SemiBold.ttf';
import loraMedium from './fonts/Lora-Medium.ttf';
import loraSemiBold from './fonts/Lora-SemiBold.ttf';
import ralewayBold from './fonts/Raleway-Bold.ttf';
import robotoBold from './fonts/Roboto-Bold.ttf';
import robotoItalic from './fonts/Roboto-Italic.ttf';
import robotoRegular from './fonts/Roboto-Regular.ttf';
import jennifer from './logos/eden-jennifer.png';
import type { InvoiceAssets, InvoiceFonts } from './pdf';

// Static TTFs, because pdf-lib cannot select a weight of the variable fonts google/fonts ships. Figtree from
// erikdkennedy/figtree@032dfa7, Lora from cyrealtype/Lora-Cyrillic@403b1a6, Raleway Bold from theleagueof/raleway
// release 4.101 (static/TTF), Roboto from googlefonts/roboto-3-classic release v3.015 (web/static), the release
// google/fonts packages. Licences: the OFL-*.txt files beside them.
// Logos: her own (cut from her template's .ods, the image with her name, colegiada number and phone she uses on it)
// and the Edén wordmark from her site. Hers was cut from a white page with all-or-nothing transparency, which left a
// light fringe round every letter and stray specks of the page; it is stored with real transparency instead: each edge
// pixel takes its letter's colour, as opaque as it was dark against the white, and the specks with no ink are dropped.

/** Each template font pair as files per role. Figtree has no italic, so the payment method stays upright. */
export const fontFiles: Record<TemplateFonts, Record<keyof InvoiceFonts, string>> = {
  'raleway-roboto': { name: ralewayBold, title: robotoBold, regular: robotoRegular, bold: robotoBold, italic: robotoItalic },
  'lora-figtree': { name: loraSemiBold, title: loraMedium, regular: figtreeRegular, bold: figtreeSemiBold, italic: figtreeRegular },
};

export const builtinLogos: Record<string, string> = { 'builtin:eden-jennifer': jennifer, 'builtin:eden-rotulo': rotulo };

const fetched = new Map<string, Promise<Uint8Array>>();

/** Fetched once per visit, so a file shared by two roles is the same bytes (embedded once); a failure is retried next time. */
function bytes(url: string): Promise<Uint8Array> {
  let loading = fetched.get(url);
  if (!loading) {
    loading = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error(`No se pudo preparar la factura (${response.status}). Revisa la conexión.`);
      return new Uint8Array(await response.arrayBuffer());
    });
    fetched.set(url, loading);
    loading.catch(() => fetched.delete(url));
  }
  return loading;
}

/** A data URL's bytes. */
export const dataUrlBytes = (dataUrl: string): Uint8Array => Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));

/**
 * The fonts and logo a template prints with. An uploaded logo comes from `uploaded` (Settings.logos); one no longer
 * there prints no logo rather than stopping the download.
 */
export async function invoiceAssets(template: Pick<InvoiceTemplate, 'fonts' | 'logo'>, uploaded: Record<string, string>): Promise<InvoiceAssets> {
  const files = fontFiles[template.fonts];
  const [[name, title, regular, bold, italic], logo] = await Promise.all([
    Promise.all([files.name, files.title, files.regular, files.bold, files.italic].map(bytes)),
    logoBytes(template.logo, uploaded),
  ]);
  return { fonts: { name, title, regular, bold, italic }, logo };
}

function logoBytes(key: string | null, uploaded: Record<string, string>): Promise<Uint8Array | null> | Uint8Array | null {
  if (!key) return null;
  if (builtinLogos[key]) return bytes(builtinLogos[key]);
  return uploaded[key] ? dataUrlBytes(uploaded[key]) : null;
}
