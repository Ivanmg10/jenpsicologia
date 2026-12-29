import { borrar, claves, guardar, leer } from '../../../src/blog/prueba';
import { contentType, fileProblem, FileError, safeName, shownName, SIGNED_SECONDS, type PatientFile, type StoredDocument } from '../store/fileRules';
export * from '../store/fileRules';

const prefix = 'archivo:prueba/';
type Upload = { file: PatientFile; blob: Blob };

async function read(key: string) {
  const upload = await leer<Upload>(key);
  if (!upload) throw new FileError('No se pudo descargar: inténtalo de nuevo', 404);
  return upload;
}

export async function listFiles(patientId: string): Promise<PatientFile[]> {
  const keys = (await claves()).filter((key) => key.startsWith(prefix + patientId + '/'));
  const files = await Promise.all(keys.map(async (key) => (await read(key)).file));
  return files.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function uploadFile(patientId: string, file: File, onProgress?: (fraction: number) => void): Promise<PatientFile> {
  const problem = fileProblem(file);
  if (problem) throw new FileError(problem, 0);
  const name = safeName(file.name);
  const path = `prueba/${patientId}/${crypto.randomUUID()}-${name}`;
  const info = { path, name: shownName(name), size: file.size, createdAt: new Date().toISOString(), type: contentType(file)! };
  await guardar('archivo:' + path, { file: info, blob: file });
  onProgress?.(1);
  return info;
}

export async function downloadUrl(file: Pick<PatientFile, 'path' | 'name'>): Promise<string> {
  const url = URL.createObjectURL((await read('archivo:' + file.path)).blob);
  setTimeout(() => URL.revokeObjectURL(url), SIGNED_SECONDS * 1000);
  return url;
}

export async function deleteFile(path: string): Promise<void> {
  await borrar('archivo:' + path);
}

export async function removePatientFiles(owner: string, patientId: string): Promise<void> {
  const keys = (await claves()).filter((key) => key.startsWith(`archivo:${owner}/${patientId}/`));
  await Promise.all(keys.map(borrar));
}

export async function downloadAllFiles(): Promise<StoredDocument[]> {
  const keys = (await claves()).filter((key) => key.startsWith(prefix));
  return Promise.all(keys.map(async (key) => {
    const { file, blob } = await read(key);
    return { patientId: file.path.split('/')[1], name: file.name, bytes: new Uint8Array(await blob.arrayBuffer()) };
  }));
}
