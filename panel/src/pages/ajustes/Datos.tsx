import { useRef, useState } from 'react';
import { dateLong, todayIso } from '../../format';
import { actions, getData, StoreError, useData, type AppData } from '../../store';
import { downloadAllFiles, type StoredDocument } from '../../store/files';
import { Button, useToast } from '../../ui';
import { backupProblem, backupZip, readBackup } from './backup';
import { clearDrafts, SectionCard } from './form';

function download(name: string, bytes: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/zip' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}

const failure = (error: unknown) => (error instanceof StoreError ? error.message : 'La copia no se pudo importar.');

/** Ajustes > Datos: download everything, or import a downloaded copy into her account. */
export function Datos() {
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [copy, setCopy] = useState<AppData | null>(null);
  const [importing, setImporting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const hasInvoices = useData((d) => d.invoices.length > 0);
  const lastBackup = useData((d) => d.settings.lastBackup);

  const downloadAll = async () => {
    setDownloading(true);
    // Her data is on this device; the documents come from the server, so offline the copy goes without them.
    let documents: StoredDocument[] | null = null;
    try {
      documents = await downloadAllFiles();
    } catch {
      documents = null;
    }
    const { name, bytes } = backupZip(getData(), todayIso(), documents ?? []);
    download(name, bytes);
    setDownloading(false);
    // Only a complete copy moves Hoy's monthly reminder.
    if (documents) actions.saveSettings({ lastBackup: todayIso() });
    toast(documents ? 'Copia descargada' : 'Copia descargada sin los documentos: necesitan conexión');
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const read = readBackup(new Uint8Array(await file.arrayBuffer()));
      const problem = await backupProblem(read);
      if (problem) toast(problem);
      else setCopy(read);
    } catch (error) {
      toast(error instanceof Error && error.message === 'No es una copia del panel' ? error.message : 'No se pudo leer el archivo');
    }
  };

  const importCopy = async (incoming: AppData) => {
    const before = getData();
    setImporting(true);
    try {
      clearDrafts();
      const { invoices, dropped } = await actions.importBackup(incoming);
      setCopy(null);
      // Invoices that came in stay for good, so Deshacer is offered only when none did. The documents of the patients the
      // copy left out go once it is no longer offered; Deshacer brings those patients back with theirs.
      toast(
        'Copia importada',
        invoices === 0
          ? () =>
              void actions
                .importBackup(before)
                .then((undone) => actions.releaseRemovals(undone.dropped))
                .catch((error: unknown) => toast(failure(error)))
          : undefined,
        () => actions.releaseRemovals(dropped),
      );
    } catch (error) {
      toast(failure(error));
    } finally {
      setImporting(false);
    }
  };

  return (
    <SectionCard id="datos" title="Datos y copia">
      <div className="flex flex-col gap-1">
        <span className="font-semibold text-ink">Pacientes, sesiones, facturas, ajustes y documentos</span>
        <span className="text-sm text-ink-2">ZIP con la copia completa, dos CSV y los documentos de cada ficha (carpeta documentos)</span>
        <span className="text-sm text-ink-2">{lastBackup ? `Última copia: ${dateLong(lastBackup)}.` : 'Aún no hay ninguna copia completa.'} El aviso para la siguiente sale en la pantalla Hoy.</span>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" disabled={downloading} onClick={() => void downloadAll()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
          </svg>
          {downloading ? 'Preparando…' : 'Descargar todo'}
        </Button>
        <Button onClick={() => fileInput.current?.click()}>Importar copia</Button>
        <input
          ref={fileInput}
          type="file"
          accept=".zip,.json,application/zip,application/json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            void pickFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      {copy && (
        <div role="alertdialog" aria-labelledby="datos-confirm" className="flex flex-col gap-3 rounded-control bg-warn-bg p-4 text-warn-fg">
          <p id="datos-confirm" className="font-semibold">
            {hasInvoices
              ? `Se cambian pacientes, sesiones y ajustes por los de la copia: ${copy.patients.length} pacientes, ${copy.sessions.length} sesiones. Tus facturas no cambian.`
              : `Se cambian todos los datos por los de la copia: ${copy.patients.length} pacientes, ${copy.sessions.length} sesiones, ${copy.invoices.length} facturas.`}{' '}
            Los documentos no se importan: cada ficha que sigue conserva los suyos, y los de las fichas que no están en la copia se eliminan.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button autoFocus disabled={importing} className="border-warn-fg text-warn-fg" onClick={() => void importCopy(copy)}>
              {importing ? 'Importando…' : 'Importar'}
            </Button>
            <Button variant="ghost" disabled={importing} className="text-warn-fg" onClick={() => setCopy(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
