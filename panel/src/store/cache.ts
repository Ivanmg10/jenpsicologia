import type { AppData } from './index';
import type { Op } from './queue';

// This device's copy of her data and the writes it still owes, per account, so the panel opens instantly and nothing
// typed offline is lost. localStorage may be blocked or full: then the panel works from memory and the server alone.

export interface Local {
  /** Null after she signs out: the data goes, writes not yet sent stay until they are. */
  data: AppData | null;
  queue: Op[];
  /** Deleted patients whose documents storage refused to remove (StoreStatus.unremovedFiles). */
  unremovedFiles: string[];
  /** Deleted patients whose documents wait while Deshacer is offered (store: heldRemovals); the next open sends them. */
  heldRemovals: string[];
}

const key = (owner: string) => `eden.local.${owner}`;

export const cache = {
  load(owner: string): Local | null {
    try {
      const raw = localStorage.getItem(key(owner));
      return raw === null ? null : parse(raw);
    } catch {
      return null;
    }
  },
  save(owner: string, local: Local): void {
    try {
      if (local.data === null && local.queue.length === 0 && local.unremovedFiles.length === 0 && local.heldRemovals.length === 0) localStorage.removeItem(key(owner));
      else localStorage.setItem(key(owner), JSON.stringify(local));
    } catch {
      // Blocked or full: memory and the server still hold everything.
    }
  },
};

/** A stored copy of this version, or null for anything else (JSON.parse throws on a damaged value). */
function parse(raw: string): Local | null {
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value) || !Array.isArray(value.queue)) return null;
  const { data } = value;
  // A copy saved before the list existed has none.
  const unremovedFiles = Array.isArray(value.unremovedFiles) ? (value.unremovedFiles as string[]) : [];
  const heldRemovals = Array.isArray(value.heldRemovals) ? (value.heldRemovals as string[]) : [];
  if (data === null) return { data: null, queue: value.queue as Op[], unremovedFiles, heldRemovals };
  const complete =
    isRecord(data) &&
    data.version === 1 &&
    Array.isArray(data.patients) &&
    Array.isArray(data.sessions) &&
    Array.isArray(data.invoices) &&
    isRecord(data.settings) &&
    isRecord(data.verifactu) &&
    isRecord(data.ui);
  return complete ? { data: data as unknown as AppData, queue: value.queue as Op[], unremovedFiles, heldRemovals } : null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
