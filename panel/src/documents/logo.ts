import { sha256Hex } from '../domain/verifactu/huella';

// A logo she uploads for her invoices. It lives in her settings, which sync to her phone, so it is made only as large as
// print needs: at most LOGO_SIDE pixels a side (her logo prints about 37 mm wide, so that is over 1000 dpi).

export const LOGO_SIDE = 1600;
/** The settings row stays light to sync; a logo over this after resizing is refused with a message. */
export const LOGO_BYTES = 1_500_000;

const blobOf = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No se pudo leer la imagen'))), type, quality));

const dataUrlOf = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.readAsDataURL(blob);
  });

/** The image as a PNG data URL (JPEG on white when a PNG would be heavy), and the key a template names it by. */
export async function prepareLogo(file: File): Promise<{ key: string; dataUrl: string }> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Usa una imagen PNG o JPG');
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('No se pudo leer la imagen');
  });
  const scale = Math.min(1, LOGO_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No se pudo leer la imagen');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  let blob = await blobOf(canvas, 'image/png');
  if (blob.size > LOGO_BYTES) {
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    blob = await blobOf(canvas, 'image/jpeg', 0.9);
  }
  if (blob.size > LOGO_BYTES) throw new Error('La imagen es demasiado grande');
  const dataUrl = await dataUrlOf(blob);
  return { key: `logo:${(await sha256Hex(dataUrl)).slice(0, 16)}`, dataUrl };
}
