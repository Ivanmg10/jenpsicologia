import { useSyncExternalStore } from 'react';

// How the panel reaches the connector functions (supabase/functions/README.md). The sign-in module wires it once,
// after sign-in, with configureConnectors(); until then every connection reads as unavailable.

export interface ConnectorBackend {
  /** The Supabase project URL. */
  url: string;
  /** The project's publishable key. */
  key: string;
  /** Her session's access token, or null once signed out. */
  accessToken: () => Promise<string | null>;
}

let backend: ConnectorBackend | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function configureConnectors(next: ConnectorBackend | null): void {
  backend = next;
  for (const listener of listeners) listener();
}

export const useConnectorsAvailable = (): boolean => useSyncExternalStore(subscribe, () => backend !== null);

/** A failed call, by the code the function answered (supabase/functions/_shared/http.ts) or what went wrong here. */
export class ConnectorError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

async function request(path: string, init: RequestInit): Promise<Response> {
  if (!backend) throw new ConnectorError('offline', 0);
  const token = await backend.accessToken();
  if (!token) throw new ConnectorError('auth', 401);
  let response: Response;
  try {
    response = await fetch(backend.url + path, {
      ...init,
      headers: { apikey: backend.key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers },
    });
  } catch {
    throw new ConnectorError('network', 0);
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
    throw new ConnectorError(typeof body?.error === 'string' ? body.error : String(response.status), response.status);
  }
  return response;
}

export async function callFunction<T>(name: string, body: unknown = {}): Promise<T> {
  return (await request(`/functions/v1/${name}`, { method: 'POST', body: JSON.stringify(body) })).json() as Promise<T>;
}

export async function rpc<T>(name: string): Promise<T> {
  return (await request(`/rest/v1/rpc/${name}`, { method: 'POST', body: '{}' })).json() as Promise<T>;
}

export async function restWrite(path: string, method: 'POST' | 'DELETE', body?: unknown): Promise<void> {
  await request(`/rest/v1/${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { Prefer: 'return=minimal' } });
}
