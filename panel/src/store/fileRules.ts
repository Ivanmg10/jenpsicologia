export const BUCKET = 'patient-files';
/** The bucket's file_size_limit. */
export const MAX_BYTES = 10 * 1024 * 1024;
/** Seconds a download link works. */
export const SIGNED_SECONDS = 60;

/** The types the bucket accepts (allowed_mime_types), by the extensions a file of each may carry. */
const typeByExtension: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  heic: 'image/heic',
  heif: 'image/heif',
  webp: 'image/webp',
};
const allowedTypes = new Set(Object.values(typeByExtension));
/** The file picker's accept: the same types, and their extensions for a browser that does not know a HEIC's type. */
export const ACCEPT = [...allowedTypes, ...Object.keys(typeByExtension).map((ext) => `.${ext}`)].join(',');

export const uploadText = {
  tooBig: 'No se pudo subir: el archivo pasa de 10 MB',
  wrongType: 'No se pudo subir: solo PDF o fotos (JPG, PNG, HEIC o WEBP)',
  offline: 'No se pudo subir: no hay conexión',
  signedOut: 'No se pudo subir: vuelve a entrar',
  failed: 'No se pudo subir: inténtalo de nuevo',
};

/** A storage call that failed: a message she can read, and the HTTP status (0: the server was not reached). */
export class FileError extends Error {
  override name = 'FileError';
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface PatientFile {
  /** Its path in the bucket: <owner>/<patient id>/<uuid>-<safe name>. */
  path: string;
  /** The name she sees and downloads it as. */
  name: string;
  size: number;
  /** When it was uploaded (ISO). */
  createdAt: string;
  type: string;
}

/**
 * The type the bucket stores a file as, or null if not accepted: its name must end in an accepted extension (a renamed
 * "x.exe" sent as a PDF is refused), and its own type, when the browser gives one, must be accepted too.
 */
export function contentType(file: { name: string; type: string }): string | null {
  const dot = file.name.lastIndexOf('.');
  const byExtension = dot > 0 ? typeByExtension[file.name.slice(dot + 1).toLowerCase()] : undefined;
  if (!byExtension) return null;
  if (!file.type) return byExtension;
  return allowedTypes.has(file.type) ? file.type : null;
}

/** Why a file cannot be uploaded, in her words, or null. */
export function fileProblem(file: { name: string; type: string; size: number }): string | null {
  if (!contentType(file)) return uploadText.wrongType;
  if (file.size > MAX_BYTES) return uploadText.tooBig;
  return null;
}

// Storage takes ASCII keys only. Letters, digits, spaces and . _ ( ) - stay as they are; any other character is kept
// as @<hex code point>; ("ñ" as "@f1;"), so the name she sees and downloads is hers, accents and all.
const plainChar = /^[A-Za-z0-9 ._()-]$/;
const encodeChar = (c: string) => (plainChar.test(c) ? c : `@${c.codePointAt(0)!.toString(16)};`);
const MAX_STEM_CHARS = 100;
const MAX_STEM_KEY = 400;

/**
 * The object name for a file she uploads: her name (spaces tidied, at most 100 characters before the extension,
 * "documento" when nothing is left) written in the characters storage accepts. shownName turns it back.
 */
export function safeName(name: string): string {
  const tidy = name.normalize('NFC').replace(/[/\\\u0000-\u001f\u007f]+/g, '-').replace(/\s+/g, ' ').trim();
  const dot = tidy.lastIndexOf('.');
  const extension = dot >= 0 && /^[A-Za-z0-9]{1,10}$/.test(tidy.slice(dot + 1)) ? tidy.slice(dot).toLowerCase() : '';
  const stem = [...(extension ? tidy.slice(0, dot) : tidy).replace(/^[\s.-]+|[\s.-]+$/g, '')];
  let key = '';
  for (const c of stem.slice(0, MAX_STEM_CHARS)) {
    const next = key + encodeChar(c);
    if (next.length > MAX_STEM_KEY) break;
    key = next;
  }
  return (key.replace(/[\s.]+$/, '') || 'documento') + extension;
}

const uuidPrefix = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/;
/** The name she sees: the object's name without the uuid that keeps two uploads of one file apart, characters restored. */
export const shownName = (objectName: string): string =>
  objectName.replace(uuidPrefix, '').replace(/@([0-9a-f]{1,6});/g, (whole, hex: string) => {
    const point = parseInt(hex, 16);
    return point <= 0x10ffff ? String.fromCodePoint(point) : whole;
  });

export interface StoredDocument {
  /** The folder it is in: the patient's id. */
  patientId: string;
  name: string;
  bytes: Uint8Array;
}
