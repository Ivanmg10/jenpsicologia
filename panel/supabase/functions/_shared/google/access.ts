// Her Google access token for one request or drain run, refreshed when it expires or Google answers 401.

import { googleUrls, secret } from '../config.ts';
import { GrantRevoked, HttpError } from '../errors.ts';
import type { Access, Deps } from '../types.ts';
import { type GoogleClient, refreshAccess } from './oauth.ts';

export const googleClient = (env: Deps['env']): GoogleClient => ({ id: secret(env, 'GOOGLE_CLIENT_ID'), secret: secret(env, 'GOOGLE_CLIENT_SECRET') });

/** Refresh a minute early, so a token never expires between the check and the call. */
const EARLY_MS = 60_000;

export async function googleAccess(deps: Deps, owner: string): Promise<Access> {
  const row = await deps.db.token(owner, 'google');
  if (!row) throw new HttpError(409, 'not_connected');
  if (row.broken_at) throw new GrantRevoked('google');
  let token = row.access_token;
  let expiresAt = row.expires_at ? Date.parse(row.expires_at) : 0;
  const renew = async (): Promise<string> => {
    try {
      if (!row.refresh_token) throw new GrantRevoked('google');
      const tokens = await refreshAccess(deps.fetch, googleUrls(deps.env), googleClient(deps.env), row.refresh_token);
      token = tokens.access_token;
      expiresAt = deps.now().getTime() + tokens.expires_in * 1000;
      await deps.db.saveToken({
        owner,
        provider: 'google',
        access_token: token,
        expires_at: new Date(expiresAt).toISOString(),
        ...(tokens.refresh_token ? { refresh_token: tokens.refresh_token } : {}),
      });
      return token;
    } catch (error) {
      if (error instanceof GrantRevoked) await deps.db.markBroken(owner, 'google');
      throw error;
    }
  };
  return { token: async () => (expiresAt - EARLY_MS < deps.now().getTime() ? renew() : token), renew };
}
