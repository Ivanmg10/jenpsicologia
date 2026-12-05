// Google OAuth 2.0 for web server apps: https://developers.google.com/identity/protocols/oauth2/web-server

import type { GoogleUrls } from '../config.ts';
import { GrantRevoked, providerError } from '../errors.ts';

/** The fewest scopes the connector needs (https://developers.google.com/workspace/calendar/api/auth):
 *  events.owned writes and reads events on calendars she owns (insert, patch, delete, move, list);
 *  calendarlist.readonly lists her calendars for the picker and gives each one's time zone. */
export const EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned';
export const CALENDAR_LIST_SCOPE = 'https://www.googleapis.com/auth/calendar.calendarlist.readonly';

export interface GoogleClient {
  id: string;
  secret: string;
}

export interface GoogleTokens {
  access_token: string;
  expires_in: number;
  /** Returned on consent; prompt=consent asks for it on every connect. */
  refresh_token?: string;
  /** What she granted: granular consent lets her untick a scope. */
  scope: string;
}

export function consentUrl(urls: GoogleUrls, client: GoogleClient, redirectUri: string, state: string): string {
  const url = new URL(urls.auth);
  url.search = new URLSearchParams({
    client_id: client.id,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: [EVENTS_SCOPE, CALENDAR_LIST_SCOPE].join(' '),
    // offline: a refresh token, so the drains work while she is away; consent: a new one on every reconnect.
    access_type: 'offline',
    prompt: 'consent',
    state,
  }).toString();
  return url.toString();
}

async function tokenRequest(fetcher: typeof fetch, urls: GoogleUrls, form: Record<string, string>): Promise<GoogleTokens> {
  const response = await fetcher(urls.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString(),
  });
  if (!response.ok) {
    const error = await providerError('google', response);
    // invalid_grant: the code or refresh token is expired or revoked; she has to consent again.
    if (error.code === 'invalid_grant') throw new GrantRevoked('google');
    throw error;
  }
  return (await response.json()) as GoogleTokens;
}

export const exchangeCode = (fetcher: typeof fetch, urls: GoogleUrls, client: GoogleClient, code: string, redirectUri: string) =>
  tokenRequest(fetcher, urls, { code, client_id: client.id, client_secret: client.secret, redirect_uri: redirectUri, grant_type: 'authorization_code' });

export const refreshAccess = (fetcher: typeof fetch, urls: GoogleUrls, client: GoogleClient, refreshToken: string) =>
  tokenRequest(fetcher, urls, { refresh_token: refreshToken, client_id: client.id, client_secret: client.secret, grant_type: 'refresh_token' });

/** Revoking the refresh token ends the whole grant. Google answers 400 for a token already revoked: that is done too. */
export async function revokeGrant(fetcher: typeof fetch, urls: GoogleUrls, token: string): Promise<void> {
  const response = await fetcher(urls.revoke, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }).toString(),
  });
  if (!response.ok && response.status !== 400) throw await providerError('google', response);
}

export const grantedScopes = (scope: string | undefined): string[] => (scope ?? '').split(/\s+/).filter(Boolean);
