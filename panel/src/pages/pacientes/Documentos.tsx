import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Patient } from '../../domain/types';
import { dateShort, todayIso } from '../../format';
import { Icon } from '../../Icon';
import { ACCEPT, deleteFile, downloadUrl, fileProblem, listFiles, uploadFile, uploadText, type PatientFile } from '../../store/files';
import { Button, Card, useToast } from '../../ui';

// The "Documentos" card of a patient's file: the consent form and anything else she keeps with it, in her Supabase
// Storage (store/files.ts). Upload from the computer, or with the phone's camera; list, download and delete. Documents
// live only on the server, so the card needs a connection.

const subscribeOnline = (listener: () => void) => {
  addEventListener('online', listener);
  addEventListener('offline', listener);
  return () => {
    removeEventListener('online', listener);
    removeEventListener('offline', listener);
  };
};
const useOnline = (): boolean => useSyncExternalStore(subscribeOnline, () => navigator.onLine);

/** A phone or tablet, where "Hacer foto" opens the camera. */
const touch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** "350 KB", "1,2 MB". */
export const sizeText = (bytes: number): string =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toLocaleString('es-ES', { maximumFractionDigits: 1 })} MB`;

/** How many documents a patient has (null while unknown or offline), read while `active`. */
export function useFileCount(patientId: string, active: boolean): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    listFiles(patientId).then(
      (files) => live && setCount(files.length),
      () => live && setCount(null),
    );
    return () => {
      live = false;
    };
  }, [patientId, active]);
  return count;
}

interface Upload {
  id: number;
  name: string;
  progress: number;
}

interface Problem {
  id: number;
  name: string;
  message: string;
}

const iconButton = 'grid size-11 flex-none place-items-center rounded-lg text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-50';
const confirmButton = 'min-h-11 rounded-control px-3 text-sm font-semibold';

export function Documents({ patient }: { patient: Patient }) {
  const online = useOnline();
  const toast = useToast();
  const [files, setFiles] = useState<PatientFile[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);

  const load = useCallback(() => {
    let live = true;
    setLoadFailed(false);
    listFiles(patient.id).then(
      (list) => live && setFiles(list),
      () => live && setLoadFailed(true),
    );
    return () => {
      live = false;
    };
  }, [patient.id]);
  useEffect(() => (online ? load() : undefined), [online, load]);

  const upload = (picked: FileList | null) => {
    if (!picked?.length) return;
    setProblems([]);
    for (const file of Array.from(picked)) {
      const id = ++nextId.current;
      const problem = fileProblem(file);
      if (problem) {
        setProblems((list) => [...list, { id, name: file.name, message: problem }]);
        continue;
      }
      setUploads((list) => [...list, { id, name: file.name, progress: 0 }]);
      uploadFile(patient.id, file, (progress) => setUploads((list) => list.map((u) => (u.id === id ? { ...u, progress } : u))))
        .then(
          (stored) => {
            setFiles((list) => [stored, ...(list ?? [])]);
            toast(`Documento subido: ${stored.name}`);
          },
          (error: unknown) => setProblems((list) => [...list, { id, name: file.name, message: error instanceof Error && error.name === 'FileError' ? error.message : uploadText.failed }]),
        )
        .finally(() => setUploads((list) => list.filter((u) => u.id !== id)));
    }
  };

  const download = async (file: PatientFile) => {
    setBusy(file.path);
    try {
      // The link names the file (Content-Disposition: attachment), so following it downloads rather than leaving the page.
      Object.assign(document.createElement('a'), { href: await downloadUrl(file) }).click();
    } catch (error) {
      toast(error instanceof Error && error.name === 'FileError' ? error.message : 'No se pudo descargar: inténtalo de nuevo');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (file: PatientFile) => {
    setBusy(file.path);
    try {
      await deleteFile(file.path);
      setFiles((list) => (list ?? []).filter((f) => f.path !== file.path));
      setConfirming(null);
      toast(`Documento eliminado: ${file.name}`);
    } catch (error) {
      toast(error instanceof Error && error.name === 'FileError' ? error.message : 'No se pudo eliminar: inténtalo de nuevo');
    } finally {
      setBusy(null);
    }
  };

  const picked = (input: HTMLInputElement) => {
    upload(input.files);
    input.value = '';
  };

  return (
    <Card
      title="Documentos"
      actions={
        online && (
          <span className="flex flex-wrap gap-2">
            <Button onClick={() => picker.current?.click()}>
              <Icon name="upload" />
              Subir
            </Button>
            {touch() && (
              <Button onClick={() => camera.current?.click()}>
                <Icon name="camera" />
                Hacer foto
              </Button>
            )}
          </span>
        )
      }
    >
      <input ref={picker} type="file" multiple accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => picked(e.target)} />
      <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => picked(e.target)} />
      <div className="flex flex-col px-3 pb-3">
        {!online ? (
          <p className="px-3 py-4 text-ink-2">Los documentos necesitan conexión: se verán cuando vuelva.</p>
        ) : (
          <>
            {problems.map((p) => (
              <div key={p.id} role="alert" className="mx-3 mb-2 flex items-start gap-2 rounded-control bg-miss-bg py-2 pr-1 pl-3 text-sm text-miss-fg">
                <span className="min-w-0 flex-1 py-1.5">
                  <span className="block font-semibold break-words">{p.name}</span>
                  {p.message}
                </span>
                <button type="button" aria-label="Cerrar aviso" onClick={() => setProblems((list) => list.filter((x) => x.id !== p.id))} className="grid size-9 flex-none place-items-center rounded-lg hover:bg-surface-2">
                  <Icon name="x" size={16} />
                </button>
              </div>
            ))}
            {uploads.map((u) => (
              <div key={u.id} className="flex flex-col gap-1.5 border-b border-line-soft px-3 py-3">
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 break-words">Subiendo {u.name}</span>
                  <span className="flex-none text-ink-2 tabular-nums">{Math.round(u.progress * 100)} %</span>
                </span>
                <span role="progressbar" aria-label={`Subiendo ${u.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(u.progress * 100)} className="block h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round(u.progress * 100)}%` }} />
                </span>
              </div>
            ))}
            {(files ?? []).map((file) => (
              <div key={file.path} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line-soft py-1.5 pl-3 last:border-b-0">
                <span className="flex-none text-ink-2">
                  <Icon name={file.type.startsWith('image/') ? 'image' : 'document'} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col leading-snug">
                  <span className="break-words">{file.name}</span>
                  <span className="text-[13px] text-ink-2 tabular-nums">
                    {dateShort(todayIso(new Date(file.createdAt)))} · {sizeText(file.size)}
                  </span>
                </span>
                {confirming === file.path ? (
                  <span role="group" aria-label={`Eliminar ${file.name}`} className="flex w-full flex-wrap items-center justify-end gap-2 pb-1">
                    <span className="text-sm text-ink">Se elimina para siempre</span>
                    <button type="button" autoFocus disabled={busy === file.path} onClick={() => void remove(file)} className={`${confirmButton} bg-miss-bg text-miss-fg disabled:opacity-50`}>
                      Eliminar
                    </button>
                    <button type="button" onClick={() => setConfirming(null)} className={`${confirmButton} font-normal text-ink-2 hover:bg-surface-2`}>
                      Cancelar
                    </button>
                  </span>
                ) : (
                  <span className="flex flex-none">
                    <button type="button" aria-label={`Descargar ${file.name}`} title="Descargar" disabled={busy === file.path} onClick={() => void download(file)} className={iconButton}>
                      <Icon name="download" />
                    </button>
                    <button type="button" aria-label={`Eliminar ${file.name}`} title="Eliminar" onClick={() => setConfirming(file.path)} className={iconButton}>
                      <Icon name="trash" />
                    </button>
                  </span>
                )}
              </div>
            ))}
            {files === null && !loadFailed && <p className="px-3 py-4 text-ink-2">Cargando…</p>}
            {loadFailed && (
              <p className="px-3 py-4 text-ink-2">
                No se pudieron cargar los documentos.{' '}
                <button type="button" onClick={load} className="min-h-11 font-semibold text-accent-ink underline">
                  Reintentar
                </button>
              </p>
            )}
            {files?.length === 0 && uploads.length === 0 && (
              <p className="px-3 py-4 text-ink-2">Sin documentos. Sube el consentimiento informado u otros: PDF o fotos, hasta 10 MB.</p>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
