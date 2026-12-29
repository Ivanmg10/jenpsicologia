import { AuthError, type AuthChangeEvent, type Session, type SupabaseClient } from '@supabase/supabase-js';

export const project: typeof import('../store/client').project = () => ({ url: location.origin, key: 'prueba' });
const out = 'eden.prueba.fuera';
const session: Session = {
  access_token: 'prueba', token_type: 'bearer', refresh_token: '', expires_in: 3600,
  user: { id: 'prueba', email: 'prueba@ejemplo.com', aud: '', created_at: '', app_metadata: {}, user_metadata: {} },
};
const current = () => localStorage.getItem(out) ? null : session;
type Listener = (event: AuthChangeEvent, session: Session | null) => void;
let tell: Listener | undefined;
const unavailable = new AuthError('En esta prueba no se puede conectar', 403, 'prueba');
type Auth = Pick<SupabaseClient['auth'], 'onAuthStateChange' | 'getSession' | 'signInWithPassword' | 'signInWithOAuth' |
  'linkIdentity' | 'resetPasswordForEmail' | 'updateUser' | 'signOut'>;
const auth: Auth = {
  onAuthStateChange(callback: Listener) {
    tell = callback;
    callback('INITIAL_SESSION', current());
    return { data: { subscription: { id: 'prueba', callback, unsubscribe: () => { tell = undefined; } } } };
  },
  getSession: async () => current() ? { data: { session }, error: null } : { data: { session: null }, error: null },
  async signInWithPassword() {
    localStorage.removeItem(out);
    tell?.('SIGNED_IN', session);
    return { data: { session, user: session.user }, error: null };
  },
  signInWithOAuth: async () => ({ data: { provider: 'google', url: null }, error: unavailable }),
  linkIdentity: async () => ({ data: { provider: 'google', url: null, user: null, session: null }, error: unavailable }),
  resetPasswordForEmail: async () => ({ data: {}, error: null }),
  updateUser: async () => ({ data: { user: session.user }, error: null }),
  async signOut() {
    localStorage.setItem(out, '1');
    tell?.('SIGNED_OUT', null);
    return { error: null };
  },
};

const channel = { on: () => channel, subscribe: () => channel };
export const db = () => ({ auth, channel: () => channel, removeChannel: async () => 'ok' });
