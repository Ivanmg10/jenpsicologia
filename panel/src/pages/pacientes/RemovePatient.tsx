import { useState } from 'react';
import type { Patient } from '../../domain/types';
import { displayName } from '../../format';
import { actions, useData } from '../../store';
import { Button, useToast } from '../../ui';
import { useFileCount } from './Documentos';
import { removalText } from './patients';

const danger = 'min-h-11 rounded-control px-3 text-sm font-semibold';

/**
 * Takes a patient out of her lists: deleted with their sessions (inline confirm, then Deshacer) when no invoice names them
 * and they have no documents; archived otherwise, because issued invoices are kept for 4 years and documents belong to her
 * clinical record. An archived one keeps everything and can be recovered. Deleting waits until the document count is known.
 * `confirming` starts on the question (the list's row menu); the file starts on the button.
 */
export function RemovePatient({ patient, confirming = false, onDone }: { patient: Patient; confirming?: boolean; onDone?: (outcome: 'deleted' | 'archived' | 'recovered' | 'cancelled') => void }) {
  const hasInvoices = useData((d) => d.invoices.some((i) => i.patientId === patient.id));
  const sessionCount = useData((d) => d.sessions.filter((s) => s.patientId === patient.id).length);
  const discreet = useData((d) => d.ui.discreet);
  const toast = useToast();
  const [asking, setAsking] = useState(confirming);
  const documents = useFileCount(patient.id, asking && !hasInvoices && !patient.archived);
  const name = displayName(patient, discreet);

  const setArchived = (archived: boolean) => {
    actions.savePatient({ ...patient, archived: archived || undefined });
    toast(archived ? `Ficha archivada: ${name}` : `Ficha recuperada: ${name}`, () => actions.savePatient(patient));
    onDone?.(archived ? 'archived' : 'recovered');
  };

  if (patient.archived) {
    return (
      <Button onClick={() => setArchived(false)} className="text-sm font-semibold">
        Recuperar
      </Button>
    );
  }

  // Issued invoices are kept 4 years, and documents (a signed consent, a report) are part of her clinical record, kept
  // too: a patient with either is archived, never deleted.
  const keeps = hasInvoices ? 'Tiene facturas, que se guardan 4 años' : asking && documents !== null && documents > 0 ? 'Tiene documentos, que se guardan con su ficha' : null;
  if (keeps) {
    return (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button onClick={() => setArchived(true)} className="text-sm font-semibold">
          Archivar
        </Button>
        <span className="text-sm text-ink-2">{keeps}</span>
        {confirming && (
          <button type="button" onClick={() => onDone?.('cancelled')} className={`${danger} font-normal text-ink-2 hover:bg-surface-2`}>
            Cancelar
          </button>
        )}
      </span>
    );
  }

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={`${danger} text-miss-fg hover:bg-surface-2`}>
        Eliminar paciente
      </button>
    );
  }

  const remove = () => {
    const removed = actions.deletePatient(patient.id);
    toast(`Ficha eliminada: ${name}`, () => actions.restoreDeleted(removed), () => actions.releaseRemovals([patient.id]));
    onDone?.('deleted');
  };
  return (
    <span role="group" aria-label={`Eliminar a ${name}`} className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-ink">{documents === null ? 'Comprobando sus documentos (necesita conexión)…' : removalText(name, sessionCount, 0)}</span>
      <button type="button" autoFocus disabled={documents === null} onClick={remove} className={`${danger} bg-miss-bg text-miss-fg disabled:opacity-50`}>
        Eliminar
      </button>
      <button type="button" onClick={() => (confirming ? onDone?.('cancelled') : setAsking(false))} className={`${danger} font-normal text-ink-2 hover:bg-surface-2`}>
        Cancelar
      </button>
    </span>
  );
}
