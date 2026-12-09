// Her Notion access token for one request or drain run, renewed with the refresh token when Notion answers 401.

import { notionApi, secret } from '../config.ts';
import { GrantRevoked, HttpError } from '../errors.ts';
import type { Access, Db, Deps } from '../types.ts';
import { type NotionClient, refreshAccess } from './oauth.ts';

export const notionClient = (env: Deps['env']): NotionClient => ({ id: secret(env, 'NOTION_CLIENT_ID'), secret: secret(env, 'NOTION_CLIENT_SECRET') });

/** What it needs of the functions' deps; scripts/backfill.ts passes its own. */
export type AccessDeps = Pick<Deps, 'env' | 'fetch' | 'now'> & { db: Pick<Db, 'token' | 'saveToken' | 'markBroken'> };

export async function notionAccess(deps: AccessDeps, owner: string): Promise<Access> {
  const row = await deps.db.token(owner, 'notion');
  if (!row) throw new HttpError(409, 'not_connected');
  if (row.broken_at) throw new GrantRevoked('notion');
  let token = row.access_token;
  let refresh = row.refresh_token;
  let expiresAt = row.expires_at ? Date.parse(row.expires_at) : null;
  const renew = async (): Promise<string> => {
    try {
      if (!refresh) throw new GrantRevoked('notion');
      const next = await refreshAccess(deps.fetch, notionApi(deps.env), notionClient(deps.env), refresh);
      // Each refresh returns a new pair; the old refresh token stops working.
      token = next.access_token;
      refresh = next.refresh_token ?? refresh;
      expiresAt = next.expires_in ? deps.now().getTime() + next.expires_in * 1000 : null;
      await deps.db.saveToken({ owner, provider: 'notion', access_token: token, refresh_token: refresh, expires_at: expiresAt ? new Date(expiresAt).toISOString() : null });
      return token;
    } catch (error) {
      if (error instanceof GrantRevoked) await deps.db.markBroken(owner, 'notion');
      throw error;
    }
  };
  return { token: async () => (expiresAt !== null && expiresAt - 60_000 < deps.now().getTime() ? renew() : token), renew };
}
