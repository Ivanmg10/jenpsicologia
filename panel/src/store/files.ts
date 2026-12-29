import { db, project } from './client';
import { BUCKET, SIGNED_SECONDS, contentType, fileProblem, FileError, safeName, shownName, uploadText, type PatientFile, type StoredDocument } from './fileRules';
export * from './fileRules';

// Documents in a patient's file (the consent form, a report she receives): Supabase Storage, private bucket
// patient-files (supabase/migrations/20261130130000_patient_files.sql). Each object lives at
// <owner>/<patient id>/<uuid>-<safe name>; the bucket's policies let an account reach only its own <owner>/ folder, and
// a download is a signed URL that lasts a minute, never a public one. Nothing here is kept on the device: documents
// need a connection.

const bucket = () => db().storage.from(BUCKET);

/** The signed-in account: the first folder of every path it may reach. */
async function owner(): Promise<string> {
  const id = (await db().auth.getSession()).data.session?.user.id;
  if (!id) throw new FileError(uploadText.signedOut, 401);
  return id;
}

/** A storage-js error as a FileError: its HTTP status, or 0 when the server was not reached. */
function failure(error: unknown, message: string): FileError {
  const status = Number((error as { status?: unknown; statusCode?: unknown })?.status ?? (error as { statusCode?: unknown })?.statusCode);
  return new FileError(message, Number.isFinite(status) ? status : 0);
}

interface Listed {
  id: string | null;
  name: string;
  created_at: string;
  metadata: { size?: number; mimetype?: string } | null;
}

async function listFolder(folder: string): Promise<Listed[]> {
  const { data, error } = await bucket().list(folder, { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } });
  if (error) throw failure(error, 'No se pudieron cargar los documentos');
  return (data ?? []) as Listed[];
}

/** A patient's documents, newest first. */
export async function listFiles(patientId: string): Promise<PatientFile[]> {
  const folder = `${await owner()}/${patientId}`;
  // Folders list with a null id; the dashboard's ".emptyFolderPlaceholder" is no document either.
  return (await listFolder(folder))
    .filter((o) => o.id && !o.name.startsWith('.'))
    .map((o) => ({ path: `${folder}/${o.name}`, name: shownName(o.name), size: o.metadata?.size ?? 0, createdAt: o.created_at, type: o.metadata?.mimetype ?? '' }));
}

/** Posts the file to the storage API with XMLHttpRequest, the one browser API that reports upload progress. */
function post(url: string, headers: Record<string, string>, body: Blob, onProgress?: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(refused(xhr.status, xhr.responseText)));
    xhr.onerror = () => reject(new FileError(uploadText.offline, 0));
    xhr.send(body);
  });
}

/** The storage API answers a refused upload with {statusCode, error}; 413 is the size limit, 415 the type list. */
function refused(status: number, body: string): FileError {
  let code = String(status);
  try {
    code = String((JSON.parse(body) as { statusCode?: unknown }).statusCode ?? status);
  } catch {
    // Not JSON (a gateway page): the status alone says what happened.
  }
  if (code === '413') return new FileError(uploadText.tooBig, 413);
  if (code === '415') return new FileError(uploadText.wrongType, 415);
  if (status === 401 || code === '401') return new FileError(uploadText.signedOut, 401);
  return new FileError(uploadText.failed, status);
}

/** Uploads a document to the patient's folder; onProgress gets the share sent, 0 to 1. */
export async function uploadFile(patientId: string, file: File, onProgress?: (fraction: number) => void): Promise<PatientFile> {
  const problem = fileProblem(file);
  if (problem) throw new FileError(problem, 0);
  const session = (await db().auth.getSession()).data.session;
  if (!session) throw new FileError(uploadText.signedOut, 401);
  const type = contentType(file)!;
  const objectName = `${crypto.randomUUID()}-${safeName(file.name)}`;
  const path = `${session.user.id}/${patientId}/${objectName}`;
  const { url, key } = project();
  await post(
    `${url}/storage/v1/object/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`,
    { authorization: `Bearer ${session.access_token}`, apikey: key, 'content-type': type, 'x-upsert': 'false', 'cache-control': 'max-age=3600' },
    file,
    onProgress,
  );
  return { path, name: shownName(objectName), size: file.size, createdAt: new Date().toISOString(), type };
}

/**
 * A link that downloads the document under its name, valid for SIGNED_SECONDS. The name goes on the link here, encoded
 * once: storage-js's own download option encodes it twice, and the file would arrive as "informado %28prueba%29.pdf".
 */
export async function downloadUrl(file: Pick<PatientFile, 'path' | 'name'>): Promise<string> {
  const { data, error } = await bucket().createSignedUrl(file.path, SIGNED_SECONDS);
  if (error || !data) throw failure(error, 'No se pudo descargar: inténtalo de nuevo');
  return `${data.signedUrl}${data.signedUrl.includes('?') ? '&' : '?'}download=${encodeURIComponent(file.name)}`;
}

export async function deleteFile(path: string): Promise<void> {
  const { data, error } = await bucket().remove([path]);
  if (error) throw failure(error, 'No se pudo eliminar: inténtalo de nuevo');
  // Storage answers a refused delete with an empty list, not an error.
  if (!data?.length) throw new FileError('No se pudo eliminar: inténtalo de nuevo', 403);
}

/** Removes every document of a patient (deletePatient queues it). Throws a FileError when storage refuses or is out of reach. */
export async function removePatientFiles(owner: string, patientId: string): Promise<void> {
  const folder = `${owner}/${patientId}`;
  for (;;) {
    const names = (await listFolder(folder)).filter((o) => o.id).map((o) => `${folder}/${o.name}`);
    if (names.length === 0) return;
    const { data, error } = await bucket().remove(names);
    if (error) throw failure(error, 'No se pudieron eliminar los documentos');
    if (!data?.length) throw new FileError('No se pudieron eliminar los documentos', 403);
  }
}

/** Every document of the account, for the backup ("Descargar todo"), a few at a time. */
export async function downloadAllFiles(): Promise<StoredDocument[]> {
  const me = await owner();
  const folders = (await listFolder(me)).filter((o) => !o.id).map((o) => o.name);
  const files = (await Promise.all(folders.map(async (patientId) => (await listFolder(`${me}/${patientId}`)).filter((o) => o.id && !o.name.startsWith('.')).map((o) => ({ patientId, objectName: o.name })))))
    .flat();
  const out: StoredDocument[] = new Array(files.length);
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const index = next++;
      const { patientId, objectName } = files[index];
      const { data, error } = await bucket().download(`${me}/${patientId}/${objectName}`);
      if (error || !data) throw failure(error, 'No se pudieron descargar los documentos');
      out[index] = { patientId, name: shownName(objectName), bytes: new Uint8Array(await data.arrayBuffer()) };
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, files.length) }, worker));
  return out;
}
