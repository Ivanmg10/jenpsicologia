import { useRef, useState } from 'react';
import { useToast } from '../../ui';

/** Runs one download at a time and says so when it fails; `busy` names the one in progress. */
export function useDownload() {
  const toast = useToast();
  const running = useRef(false);
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, download: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(key);
    try {
      await download();
    } catch (error) {
      console.error(error);
      toast('No se pudo descargar. Inténtalo de nuevo.');
    } finally {
      running.current = false;
      setBusy(null);
    }
  };
  return { busy, run };
}
