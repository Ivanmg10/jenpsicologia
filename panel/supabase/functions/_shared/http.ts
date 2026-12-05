// Request and response plumbing shared by the connector functions: CORS for the panel's origin, JSON bodies, the
// caller's identity, and errors turned into codes. Nothing here logs a request or response body.

import { drainKeys, panelUrl } from './config.ts';
import { DbError, EmailError, GrantRevoked, HttpError, MissingSecret, ProviderError } from './errors.ts';
import type { Deps, Handler } from './types.ts';

/** https://supabase.com/docs/guides/functions/cors */
function cors(deps: Deps): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': new URL(panelUrl(deps.env)).origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

/** Logs what failed without anything it carried: our errors hold codes only; others give their type and code location. */
export function logFailure(where: string, error: unknown): void {
  if (error instanceof HttpError || error instanceof ProviderError || error instanceof MissingSecret || error instanceof DbError || error instanceof EmailError) console.error(`[${where}] ${error.message}`);
  else if (error instanceof Error) console.error(`[${where}] ${error.name}`, error.stack?.split('\n').slice(1, 4).join(' | '));
  else console.error(`[${where}] failed`);
}

/** A function the panel calls with her session: preflight, CORS and error codes around the handler. */
export function panelHandler(name: string, handler: (req: Request, deps: Deps, user: string) => Promise<unknown>): Handler {
  return async (req, deps) => {
    let headers: Record<string, string> = {};
    try {
      headers = cors(deps);
      if (req.method === 'OPTIONS') return new Response('ok', { headers });
      if (req.method !== 'POST') throw new HttpError(405, 'method');
      const user = await deps.user(req);
      if (!user) throw new HttpError(401, 'auth');
      return json(await handler(req, deps, user), 200, headers);
    } catch (error) {
      return failure(name, error, headers);
    }
  };
}

export function failure(name: string, error: unknown, headers: Record<string, string> = {}): Response {
  if (error instanceof HttpError) return json({ error: error.code }, error.status, headers);
  if (error instanceof GrantRevoked) return json({ error: 'reconnect' }, 409, headers);
  logFailure(name, error);
  if (error instanceof ProviderError) return json({ error: 'provider', status: error.status }, 502, headers);
  if (error instanceof MissingSecret) return json({ error: 'config' }, 500, headers);
  return json({ error: 'internal' }, 500, headers);
}

function sameKey(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** A call from the database (pg_net, pg_cron): it carries one of the project's secret keys on apikey. */
export function isDatabaseCall(req: Request, deps: Deps): boolean {
  const key = req.headers.get('apikey') ?? '';
  return !!key && drainKeys(deps.env).some((k) => sameKey(k, key));
}

/** A drain: only the database (pg_net, pg_cron) calls it, with a secret key on apikey. It answers 202 at once and syncs
 *  in the background, so pg_net's short timeout never cuts a run. https://supabase.com/docs/guides/functions/schedule-functions */
export function drainHandler(name: string, run: (deps: Deps) => Promise<unknown>): Handler {
  return async (req, deps) => {
    if (!isDatabaseCall(req, deps)) return json({ error: 'auth' }, 401);
    deps.background(run(deps).catch((error) => logFailure(name, error)));
    return new Response(null, { status: 202 });
  };
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, 'body');
  }
}
