// Where the connectors find their secrets and the providers. Secret names: supabase/functions/README.md.

import type { Deps } from './types.ts';
import { MissingSecret } from './errors.ts';

type Env = Deps['env'];

export function secret(env: Env, name: string): string {
  const value = env(name)?.trim();
  if (!value) throw new MissingSecret(name);
  return value;
}

/** The panel's base URL, ending in /panel: where a connect round trip returns and the one origin allowed to call. */
export const panelUrl = (env: Env): string => secret(env, 'PANEL_URL').replace(/\/+$/, '');

/** The functions' address as the browser and the providers reach it: SUPABASE_URL in production. The local stack
 *  gives functions an internal SUPABASE_URL, so local runs set CONNECTORS_PUBLIC_URL to the browser-facing one. */
export const functionsUrl = (env: Env): string =>
  (env('CONNECTORS_PUBLIC_URL')?.trim() || `${secret(env, 'SUPABASE_URL')}/functions/v1`).replace(/\/+$/, '');

/** Keys a drain accepts on its apikey header: the project's secret keys (pg_net sends one from Vault). */
export function drainKeys(env: Env): string[] {
  const keys: string[] = [];
  const named = env('SUPABASE_SECRET_KEYS');
  if (named) keys.push(...Object.values(JSON.parse(named) as Record<string, string>));
  const legacy = env('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) keys.push(legacy);
  return keys.filter(Boolean);
}

// Provider endpoints. CONNECTORS_PROVIDER_URL, set only by the local end-to-end run (supabase/tests/connectors), points
// every provider at one stub server; production never sets it.
export interface GoogleUrls {
  auth: string;
  token: string;
  revoke: string;
  api: string;
}
export function googleUrls(env: Env): GoogleUrls {
  const stub = env('CONNECTORS_PROVIDER_URL');
  if (stub) return { auth: `${stub}/google/auth`, token: `${stub}/google/token`, revoke: `${stub}/google/revoke`, api: `${stub}/google/calendar/v3` };
  // https://developers.google.com/identity/protocols/oauth2/web-server ; https://developers.google.com/workspace/calendar/api/v3/reference
  return {
    auth: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    revoke: 'https://oauth2.googleapis.com/revoke',
    api: 'https://www.googleapis.com/calendar/v3',
  };
}

/** https://resend.com/docs/api-reference/introduction */
export const resendApi = (env: Env): string => {
  const stub = env('CONNECTORS_PROVIDER_URL');
  return stub ? `${stub}/resend` : 'https://api.resend.com';
};

/** https://developers.notion.com/reference/intro */
export const notionApi = (env: Env): string => {
  const stub = env('CONNECTORS_PROVIDER_URL');
  return stub ? `${stub}/notion/v1` : 'https://api.notion.com/v1';
};
