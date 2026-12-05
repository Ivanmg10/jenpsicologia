// Notion OAuth for a public integration: https://developers.notion.com/docs/authorization ;
// refresh https://developers.notion.com/reference/refresh-a-token ; revoke https://developers.notion.com/reference/revoke-token

import { GrantRevoked, providerError } from '../errors.ts';
import { NOTION_VERSION } from './api.ts';

export interface NotionClient {
  id: string;
  secret: string;
}

export interface NotionTokens {
  access_token: string;
  refresh_token?: string | null;
  /** Not documented for public connections; kept when Notion sends it. */
  expires_in?: number;
  bot_id: string;
  workspace_id: string;
  workspace_name?: string | null;
}

export function consentUrl(api: string, client: NotionClient, redirectUri: string, state: string): string {
  const url = new URL(`${api}/oauth/authorize`);
  url.search = new URLSearchParams({ client_id: client.id, response_type: 'code', owner: 'user', redirect_uri: redirectUri, state }).toString();
  return url.toString();
}

async function post(fetcher: typeof fetch, api: string, client: NotionClient, path: string, body: unknown): Promise<Response> {
  return fetcher(`${api}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${client.id}:${client.secret}`)}`,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

async function tokens(response: Response): Promise<NotionTokens> {
  if (!response.ok) {
    const error = await providerError('notion', response);
    if (error.code === 'invalid_grant') throw new GrantRevoked('notion');
    throw error;
  }
  return (await response.json()) as NotionTokens;
}

export const exchangeCode = async (fetcher: typeof fetch, api: string, client: NotionClient, code: string, redirectUri: string) =>
  tokens(await post(fetcher, api, client, '/oauth/token', { grant_type: 'authorization_code', code, redirect_uri: redirectUri }));

export const refreshAccess = async (fetcher: typeof fetch, api: string, client: NotionClient, refreshToken: string) =>
  tokens(await post(fetcher, api, client, '/oauth/token', { grant_type: 'refresh_token', refresh_token: refreshToken }));

/** A token Notion already dropped answers invalid_grant: that is revoked too. */
export async function revokeToken(fetcher: typeof fetch, api: string, client: NotionClient, token: string): Promise<void> {
  const response = await post(fetcher, api, client, '/oauth/revoke', { token });
  if (!response.ok) {
    const error = await providerError('notion', response);
    if (error.code !== 'invalid_grant') throw error;
  }
}
