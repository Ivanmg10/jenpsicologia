// A sign-in through Google that Supabase Auth refuses comes back to the panel with the reason on the URL, in the query
// and again in the fragment (error, error_code, error_description). supabase-js reads it but leaves the URL as it is.

export type RedirectError = { error: string | null; code: string | null; description: string | null };

const keys = ['error', 'error_code', 'error_description'];

/** The error Auth put on this URL, from the query or the fragment; null when there is none. */
export function readRedirectError(search: string, hash: string): RedirectError | null {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.replace(/^#/, ''));
  const get = (key: string) => query.get(key) || fragment.get(key) || null;
  const found = { error: get('error'), code: get('error_code'), description: get('error_description') };
  return found.error || found.code || found.description ? found : null;
}

/** Her line on Acceso for a failed "Entrar con Google". */
export function googleErrorMessage({ error, code, description }: RedirectError): string {
  // Sign-ups are off: a Google account that is not linked to a panel account cannot create one.
  if (code === 'signup_disabled' || /signups? not allowed/i.test(description ?? '')) {
    return 'Esa cuenta de Google no tiene acceso al panel. Entra con el email de tu cuenta.';
  }
  // Google's own refusal (she pressed Cancelar) arrives as access_denied with no Auth error code.
  if (error === 'access_denied' && !code) return 'Has cancelado el acceso con Google.';
  return 'No se pudo entrar con Google. Inténtalo de nuevo.';
}

/** The query without Auth's error keys, for replacing the URL once the message is on screen. */
export function withoutRedirectError(search: string): string {
  const params = new URLSearchParams(search);
  for (const key of keys) params.delete(key);
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}
