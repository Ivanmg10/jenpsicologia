import type { AuthError, User } from '@supabase/supabase-js';
import { useEffect, useSyncExternalStore } from 'react';
import { configureConnectors } from '../connectors/client';
import { closeStore, openStore } from '../store';
import { db, project } from '../store/client';

// Sign-in with Supabase Auth: email and password, Google, the recovery email, and the automatic sign-out after the
// idle minutes she chose. The store and the connector functions open for the signed-in account and close when she leaves.

export type AuthState =
  | { phase: 'starting' }
  | { phase: 'signedOut' }
  /** recovering: she came in through a recovery link and is choosing a new password. */
  | { phase: 'signedIn'; user: User; recovering: boolean };

let state: AuthState = { phase: 'starting' };
const listeners = new Set<() => void>();
function set(next: AuthState): void {
  state = next;
  for (const listener of listeners) listener();
}

export const useAuth = (): AuthState =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );

/** Panel addresses for links that leave and come back (Google, the emails): this origin, under the panel's base path. */
export const panelUrl = (path: string): string => `${location.origin}${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;

/** Her session's access token as it is now: getSession() renews one that expired while the device slept. */
const currentToken = async (): Promise<string | null> => (await db().auth.getSession()).data.session?.access_token ?? null;

/** Follows the session (this tab, other tabs, links that sign her in) and opens or closes the store with it. */
export function startAuth(): void {
  db().auth.onAuthStateChange((event, session) => {
    // Supabase calls this while holding its auth lock; work that calls back into auth waits for the next tick.
    setTimeout(() => {
      const user = session?.user;
      if (!user) {
        configureConnectors(null);
        void closeStore({ forget: true });
        set({ phase: 'signedOut' });
        return;
      }
      if (event === 'PASSWORD_RECOVERY') markActivity();
      openStore(user.id);
      // Every signed-in event, TOKEN_REFRESHED included, so the functions are always called with the current token.
      configureConnectors({ ...project(), accessToken: currentToken });
      set({ phase: 'signedIn', user, recovering: event === 'PASSWORD_RECOVERY' || (state.phase === 'signedIn' && state.recovering) });
    }, 0);
  });
}

/** Her message for an Auth failure. */
export function authMessage(error: AuthError): string {
  if (import.meta.env.VITE_PRUEBA === '1' && error.code === 'prueba') return 'En esta prueba no se puede conectar';
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) return 'Sin conexión. Inténtalo de nuevo.';
  switch (error.code) {
    case 'invalid_credentials':
      return 'Email o contraseña incorrectos.';
    case 'current_password_invalid':
      return 'La contraseña actual no es correcta.';
    case 'current_password_required':
      return 'Escribe tu contraseña actual.';
    case 'weak_password':
      return 'Usa al menos 8 caracteres.';
    case 'same_password':
      return 'Elige una contraseña distinta de la actual.';
    case 'email_exists':
      return 'Ese email ya es de otra cuenta.';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'Revisa la dirección de email.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Demasiados intentos: espera unos minutos.';
    case 'identity_already_exists':
      return 'Esa cuenta de Google ya está vinculada.';
    default:
      return 'No se pudo. Inténtalo de nuevo.';
  }
}

/** Signs in with email and password; resolves her error message, or null once signed in. */
export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await db().auth.signInWithPassword({ email: email.trim(), password });
  if (error) return authMessage(error);
  markActivity();
  return null;
}

/**
 * Leaves for Google's sign-in, which comes back to Acceso and from there to `returnTo` (a panel path): Auth puts a refusal
 * on that URL, and only Acceso shows it (any other page would send her there without it). Resolves an error message if
 * it cannot leave.
 */
export async function signInWithGoogle(returnTo: string): Promise<string | null> {
  markActivity();
  const redirectTo = panelUrl(`acceso?volver=${encodeURIComponent(returnTo)}`);
  const { error } = await db().auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
  return error ? authMessage(error) : null;
}

/** Emails a link to choose a new password; the link opens Acceso's Nueva contraseña, on any device. */
export async function sendRecovery(email: string): Promise<string | null> {
  const { error } = await db().auth.resetPasswordForEmail(email.trim(), { redirectTo: panelUrl('acceso?clave=nueva') });
  return error ? authMessage(error) : null;
}

/** Sets the password after a recovery link (no current password then). */
export async function setNewPassword(password: string): Promise<string | null> {
  const { data, error } = await db().auth.updateUser({ password });
  if (error) return authMessage(error);
  set({ phase: 'signedIn', user: data.user, recovering: false });
  return null;
}

/** Changes the password, proving the current one (the server checks it). */
export async function changePassword(current: string, next: string): Promise<string | null> {
  const { error } = await db().auth.updateUser({ password: next, current_password: current });
  return error ? authMessage(error) : null;
}

/** Starts changing the sign-in email: both addresses get a link, and the change happens once both are confirmed. */
export async function changeEmail(email: string): Promise<string | null> {
  const { error } = await db().auth.updateUser({ email: email.trim() }, { emailRedirectTo: panelUrl('ajustes/seguridad') });
  return error ? authMessage(error) : null;
}

/**
 * Leaves for Google to link that account, so "Entrar con Google" works with it too. A linked account is a lasting way
 * in, so she proves her password first: someone at a device she left signed in cannot add theirs.
 */
export async function linkGoogle(password: string): Promise<string | null> {
  const email = state.phase === 'signedIn' ? state.user.email : undefined;
  if (!email) return 'Vuelve a entrar para continuar.';
  const { error: refused } = await db().auth.signInWithPassword({ email, password });
  if (refused) return refused.code === 'invalid_credentials' ? 'La contraseña no es correcta.' : authMessage(refused);
  const { error } = await db().auth.linkIdentity({ provider: 'google', options: { redirectTo: panelUrl('ajustes/seguridad') } });
  return error ? authMessage(error) : null;
}

export const googleLinked = (user: User): boolean => user.identities?.some((identity) => identity.provider === 'google') ?? false;

/** Ends the session on this device and returns to Acceso; this device forgets her data (unsent changes wait for her). */
export async function signOut(reason?: 'idle'): Promise<void> {
  await closeStore({ forget: true });
  const { error } = await db().auth.signOut({ scope: 'local' });
  if (error) console.error(error);
  forgetActivity();
  window.location.assign(panelUrl(reason === 'idle' ? 'acceso?motivo=inactividad' : 'acceso'));
}

// Automatic sign-out ---------------------------------------------------------------------------------------------------

// Her last activity on this device, shared by its tabs, so the lock also holds across a sleep or a closed browser.
const activityKey = import.meta.env.VITE_PRUEBA === '1' ? 'eden.prueba.actividad' : 'eden.actividad';

function lastActivity(): number | null {
  try {
    const value = Number(localStorage.getItem(activityKey));
    return value > 0 ? value : null;
  } catch {
    return null;
  }
}

function markActivity(now = Date.now()): void {
  try {
    localStorage.setItem(activityKey, String(now));
  } catch {
    // Storage blocked: this tab's timer below still counts from its own last activity.
  }
  memoryActivity = now;
}

function forgetActivity(): void {
  try {
    localStorage.removeItem(activityKey);
  } catch {
    // Nothing stored.
  }
}

let memoryActivity = Date.now();

/** True when she has been idle on this device for `minutes` or more (null: never). */
export function idleExpired(minutes: number | null, now = Date.now()): boolean {
  if (minutes === null) return false;
  return now - (lastActivity() ?? memoryActivity) >= minutes * 60_000;
}

/** Signs her out after `minutes` without a tap, key or scroll on this device (null: never). */
export function useIdleLock(minutes: number | null): void {
  useEffect(() => {
    if (minutes === null) return;
    if (lastActivity() === null) markActivity();
    let marked = 0;
    const touch = () => {
      const now = Date.now();
      // One write every few seconds is enough to keep the lock from firing.
      if (now - marked > 5_000) {
        marked = now;
        markActivity(now);
      }
    };
    const check = () => {
      if (idleExpired(minutes)) void signOut('idle');
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    for (const event of events) window.addEventListener(event, touch, { passive: true });
    document.addEventListener('visibilitychange', check);
    // Checked by the clock rather than one long timer, which a sleeping device would delay.
    const timer = setInterval(check, 15_000);
    check();
    return () => {
      for (const event of events) window.removeEventListener(event, touch);
      document.removeEventListener('visibilitychange', check);
      clearInterval(timer);
    };
  }, [minutes]);
}
