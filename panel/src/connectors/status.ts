import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router';
import type { ConnectOutcome, ConnectorStatus, Provider } from '../../supabase/functions/_shared/contract';
import { useToast } from '../ui';
import { callFunction, rpc, useConnectorsAvailable } from './client';
import { connectOutcome } from './messages';

// Her connections as the server sees them (connector_status()), shared by every screen that shows one.

interface State {
  loaded: boolean;
  failed: boolean;
  rows: ConnectorStatus[];
}

let state: State = { loaded: false, failed: false, rows: [] };
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const set = (next: State) => {
  state = next;
  for (const listener of listeners) listener();
};

export function refreshConnectors(): Promise<void> {
  inflight ??= rpc<ConnectorStatus[]>('connector_status')
    .then(
      (rows) => set({ loaded: true, failed: false, rows }),
      () => set({ ...state, loaded: true, failed: true }),
    )
    .finally(() => (inflight = null));
  return inflight;
}

/** While a change is on its way the drain finishes within seconds: look again until nothing is pending. */
const PENDING_POLL_MS = 4000;

export function useConnectors() {
  const current = useSyncExternalStore(subscribe, () => state, () => state);
  const available = useConnectorsAvailable();
  const pending = current.rows.some((r) => r.pending > 0);
  useEffect(() => {
    if (!available) return;
    void refreshConnectors();
    const onVisible = () => document.visibilityState === 'visible' && void refreshConnectors();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [available]);
  useEffect(() => {
    if (!available || !pending) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && void refreshConnectors(), PENDING_POLL_MS);
    return () => clearInterval(timer);
  }, [available, pending]);
  const row = (provider: Provider) => current.rows.find((r) => r.provider === provider) ?? null;
  return { available, loaded: current.loaded, failed: current.failed, google: row('google'), notion: row('notion') };
}

/** Starts a connect round trip: the provider's consent page, then back to this screen. */
export async function startConnect(provider: Provider): Promise<void> {
  const { url } = await callFunction<{ url: string }>(`${provider}-connect`);
  window.location.assign(url);
}

/** Back from a consent page (?google= or ?notion=): says how it went once, then clears the address. */
export function useConnectReturn(provider: Provider): void {
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const outcome = params.get(provider) as ConnectOutcome | null;
  // Once per return, also when development mode runs effects twice.
  const said = useRef<string | null>(null);
  useEffect(() => {
    if (!outcome || said.current === outcome) return;
    said.current = outcome;
    toast(connectOutcome[outcome] ?? connectOutcome.error);
    void refreshConnectors();
    setParams((p) => {
      p.delete(provider);
      return p;
    }, { replace: true });
  }, [outcome]);
}
