// The OAuth state parameter: binds a consent round trip to the user who started it, so the callback (which Google and
// Notion reach without her session) knows whose tokens it stores and refuses a forged return. Its nonce is stored by the
// connect function (oauth_states) and taken back once by the callback, which refuses a replayed one.
// Google: https://developers.google.com/identity/protocols/oauth2/web-server (state, against CSRF).
// Notion: https://developers.notion.com/docs/authorization (state).

import type { Provider } from './contract.ts';

/** Long enough to read the consent screen; a leaked consent link stops working soon after. */
export const STATE_TTL_MS = 10 * 60 * 1000;

const encoder = new TextEncoder();
const base64url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64url = (text: string): Uint8Array => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function hmac(secret: string, payload: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(payload)));
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** A new state for her consent link, with the nonce to store until `expiresAt`. */
export async function signState(secret: string, user: string, provider: Provider, now: Date): Promise<{ state: string; nonce: string; expiresAt: Date }> {
  const nonce = base64url(crypto.getRandomValues(new Uint8Array(12)));
  const expiresAt = new Date(now.getTime() + STATE_TTL_MS);
  const payload = base64url(encoder.encode(JSON.stringify({ u: user, p: provider, n: nonce, e: expiresAt.getTime() })));
  return { state: `${payload}.${base64url(await hmac(secret, payload))}`, nonce, expiresAt };
}

export type StateCheck = { ok: true; user: string; nonce: string } | { ok: false; reason: 'invalid' | 'expired' };

export async function verifyState(secret: string, state: string, provider: Provider, now: Date): Promise<StateCheck> {
  const [payload, signature, extra] = state.split('.');
  if (!payload || !signature || extra !== undefined) return { ok: false, reason: 'invalid' };
  // Only the exact encoding signState wrote: the last base64url character carries spare bits, so a decoded compare would
  // take a variant of the same signature as valid.
  if (!sameBytes(encoder.encode(signature), encoder.encode(base64url(await hmac(secret, payload))))) return { ok: false, reason: 'invalid' };
  const claims = JSON.parse(new TextDecoder().decode(fromBase64url(payload)));
  if (claims.p !== provider || typeof claims.u !== 'string' || typeof claims.n !== 'string') return { ok: false, reason: 'invalid' };
  if (typeof claims.e !== 'number' || claims.e < now.getTime()) return { ok: false, reason: 'expired' };
  return { ok: true, user: claims.u, nonce: claims.n };
}
