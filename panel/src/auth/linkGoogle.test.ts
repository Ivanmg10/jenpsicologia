import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Linking a Google account adds a permanent way into her account, so it asks for her password first: someone at a
// device she left signed in cannot add theirs.

type Listener = (event: string, session: { user: { id: string; email: string }; access_token: string } | null) => void;
const auth = vi.hoisted(() => ({ listener: null as Listener | null, calls: [] as string[] }));

vi.mock('../store', () => ({ openStore: vi.fn(), closeStore: vi.fn(async () => undefined) }));
vi.mock('../connectors/client', () => ({ configureConnectors: vi.fn() }));
vi.mock('../store/client', () => ({
  project: () => ({ url: 'https://ref.supabase.test', key: 'sb_publishable_test' }),
  db: () => ({
    auth: {
      onAuthStateChange: (listener: Listener) => {
        auth.listener = listener;
      },
      getSession: async () => ({ data: { session: null } }),
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        auth.calls.push(`password ${email}`);
        return password === 'la-suya' ? { data: {}, error: null } : { data: {}, error: { name: 'AuthApiError', status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' } };
      },
      linkIdentity: async () => {
        auth.calls.push('link google');
        return { data: {}, error: null };
      },
    },
  }),
}));

const { linkGoogle, startAuth } = await import('./index');

beforeEach(async () => {
  vi.stubGlobal('location', { origin: 'https://panel.example.test' });
  auth.calls = [];
  startAuth();
  auth.listener!('SIGNED_IN', { user: { id: 'ella', email: 'ella@example.test' }, access_token: 't' });
  await new Promise((resolve) => setTimeout(resolve, 0));
});
afterEach(() => vi.unstubAllGlobals());

describe('linking Google', () => {
  it('links nothing without her password', async () => {
    expect(await linkGoogle('otra')).toBe('La contraseña no es correcta.');
    expect(auth.calls).toEqual(['password ella@example.test']);
  });

  it('proves her password first, then leaves for Google', async () => {
    expect(await linkGoogle('la-suya')).toBeNull();
    expect(auth.calls).toEqual(['password ella@example.test', 'link google']);
  });
});
