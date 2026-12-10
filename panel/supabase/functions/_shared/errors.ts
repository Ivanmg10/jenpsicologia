// Errors the connector code tells apart. Messages carry provider status and error codes only: provider messages can
// quote the values we sent, which are patient data. Fields are declared, not parameter properties: an admin script
// (scripts/backfill.ts) runs this code under Node, whose type stripping refuses those.

import type { Provider } from './contract.ts';

/** A provider answered with an error. */
export class ProviderError extends Error {
  readonly provider: Provider;
  readonly status: number;
  readonly code: string;
  /** Seconds the provider asked us to wait (Retry-After), when it said. */
  readonly retryAfter?: number;
  constructor(provider: Provider, status: number, code: string, retryAfter?: number) {
    super(`${provider} ${status} ${code}`);
    this.provider = provider;
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

/** The provider no longer accepts her grant (revoked, expired or deleted): only connecting again fixes it. */
export class GrantRevoked extends Error {
  readonly provider: Provider;
  constructor(provider: Provider) {
    super(`${provider} grant revoked`);
    this.provider = provider;
  }
}

/** A request this function refuses: status and a code the panel shows in Spanish. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

/** A database call failed; the Postgres error code only (messages and details can quote row values). */
export class DbError extends Error {
  constructor(code: string | undefined) {
    super(`db ${code ?? 'error'}`);
  }
}

/** The email provider (Resend) refused a send: its status and error name only (messages can quote the address). */
export class EmailError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(`resend ${status} ${code}`);
    this.status = status;
    this.code = code;
  }
}

/** A secret the function needs is not set in this environment (supabase/functions/README.md). */
export class MissingSecret extends Error {
  readonly secretName: string;
  constructor(secretName: string) {
    super(`missing secret ${secretName}`);
    this.secretName = secretName;
  }
}

/** Reads a provider error body without keeping its message: Google's {error: {errors: [{reason}], status}} or OAuth's
 *  {error: 'invalid_grant'}, Notion's {code}. */
export async function providerError(provider: Provider, response: Response): Promise<ProviderError> {
  let code = 'unknown';
  try {
    const body = await response.json();
    const error = body?.error;
    code =
      (typeof error === 'string' && error) ||
      error?.errors?.[0]?.reason ||
      error?.status ||
      (typeof body?.code === 'string' && body.code) ||
      'unknown';
  } catch {
    // Not JSON (a gateway page): the status alone says what happened.
  }
  const retryAfter = Number(response.headers.get('retry-after'));
  return new ProviderError(provider, response.status, code, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined);
}
