import { afterEach, describe, expect, it, vi } from 'vitest';
import { callFunction, ConnectorError } from '../connectors/client';

// startAuth() wires the connector functions to her session: configured at sign-in, called with the token as it is
// after a refresh, and cleared at sign-out.

type Listener = (event: string, session: { user: { id: string }; access_token: string } | null) => void;
const auth = vi.hoisted(() => ({ listener: null as Listener | null, token: null as string | null }));

vi.mock('../store', () => ({ openStore: vi.fn(), closeStore: vi.fn(async () => undefined) }));
vi.mock('../store/client', () => ({
  project: () => ({ url: 'https://ref.supabase.test', key: 'sb_publishable_test' }),
  db: () => ({
    auth: {
      onAuthStateChange: (listener: Listener) => {
        auth.listener = listener;
      },
      getSession: async () => ({ data: { session: auth.token ? { access_token: auth.token } : null } }),
    },
  }),
}));

const { startAuth } = await import('./index');
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

async function emit(event: string, token: string | null) {
  auth.token = token;
  auth.listener!(event, token ? { user: { id: 'ella' }, access_token: token } : null);
  await tick();
}

afterEach(() => vi.unstubAllGlobals());

describe('connector functions and her session', () => {
  it('are unavailable before sign-in, use the current token after a refresh, and close at sign-out', async () => {
    const fetch = vi.fn(async () => new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    startAuth();

    await expect(callFunction('google-connect')).rejects.toEqual(new ConnectorError('offline', 0));

    await emit('SIGNED_IN', 'token-1');
    await callFunction('google-connect');
    expect(fetch).toHaveBeenLastCalledWith('https://ref.supabase.test/functions/v1/google-connect', expect.objectContaining({
      headers: expect.objectContaining({ apikey: 'sb_publishable_test', Authorization: 'Bearer token-1' }),
    }));

    await emit('TOKEN_REFRESHED', 'token-2');
    await callFunction('google-connect');
    expect(fetch).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer token-2' }) }));

    await emit('SIGNED_OUT', null);
    await expect(callFunction('google-connect')).rejects.toEqual(new ConnectorError('offline', 0));
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
