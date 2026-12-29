import type { ConnectorBackend } from '../connectors/client';
export type { ConnectorBackend };

export function configureConnectors(_next: ConnectorBackend | null) {}
export const useConnectorsAvailable = () => true;

export class ConnectorError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super('En esta prueba no se puede conectar');
  }
}

export async function callFunction<T>(_name: string, _body?: unknown): Promise<T> {
  throw new ConnectorError('prueba', 0);
}

export async function rpc<T>(name: string): Promise<T> {
  if (name === 'connector_status') return [] as T;
  throw new ConnectorError('prueba', 0);
}

export async function restWrite(_path: string, _method: 'POST' | 'DELETE', _body?: unknown): Promise<void> {
  throw new ConnectorError('prueba', 0);
}
