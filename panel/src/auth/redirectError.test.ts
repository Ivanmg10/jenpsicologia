import { describe, expect, it } from 'vitest';
import { googleErrorMessage, readRedirectError, withoutRedirectError } from './redirectError';

const noAccount = 'Esa cuenta de Google no tiene acceso al panel. Entra con el email de tu cuenta.';
const cancelled = 'Has cancelado el acceso con Google.';
const failed = 'No se pudo entrar con Google. Inténtalo de nuevo.';

describe('readRedirectError', () => {
  it('reads the query', () => {
    expect(readRedirectError('?volver=%2Fhoy&error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed+for+this+instance', '')).toEqual({
      error: 'access_denied',
      code: 'signup_disabled',
      description: 'Signups not allowed for this instance',
    });
  });

  it('reads the fragment when the query has nothing', () => {
    expect(readRedirectError('?volver=%2Fhoy', '#error=access_denied&error_description=Signups%20not%20allowed%20for%20this%20instance')).toEqual({
      error: 'access_denied',
      code: null,
      description: 'Signups not allowed for this instance',
    });
  });

  it('finds nothing on a plain URL or a session in the fragment', () => {
    expect(readRedirectError('', '')).toBeNull();
    expect(readRedirectError('?volver=%2Fhoy', '#access_token=t&refresh_token=r')).toBeNull();
  });
});

describe('googleErrorMessage', () => {
  it.each([
    [{ error: 'access_denied', code: 'signup_disabled', description: 'Signups not allowed for this instance' }, noAccount],
    [{ error: 'server_error', code: 'signup_disabled', description: null }, noAccount],
    [{ error: 'access_denied', code: null, description: 'Signups not allowed for this instance' }, noAccount],
    [{ error: 'access_denied', code: null, description: null }, cancelled],
    [{ error: 'access_denied', code: null, description: 'The user denied access' }, cancelled],
    [{ error: 'server_error', code: 'unexpected_failure', description: 'Unable to exchange external code' }, failed],
    [{ error: 'access_denied', code: 'bad_oauth_state', description: 'OAuth state not found' }, failed],
    [{ error: null, code: null, description: 'Error' }, failed],
  ])('%o', (found, message) => expect(googleErrorMessage(found)).toBe(message));
});

describe('withoutRedirectError', () => {
  it('drops only the error keys', () => {
    expect(withoutRedirectError('?volver=%2Fhoy&error=access_denied&error_code=signup_disabled&error_description=x')).toBe('?volver=%2Fhoy');
    expect(withoutRedirectError('?error=access_denied')).toBe('');
  });
});
