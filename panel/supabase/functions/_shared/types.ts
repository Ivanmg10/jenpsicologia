// What the connector handlers need from the database and the runtime. db.ts implements Db with supabase-js; the unit
// tests use an in-memory one, so the handlers run in Vitest without Deno.

import type { Provider } from './contract.ts';

export type Entity = 'patient' | 'session';

/** A valid access token for a provider, and a way to get a new one when it answers 401. */
export interface Access {
  token(): Promise<string>;
  renew(): Promise<string>;
}

export interface TokenRow {
  owner: string;
  provider: Provider;
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
  account: string | null;
  config: Record<string, unknown>;
  broken_at: string | null;
}

export interface Job {
  id: number;
  owner: string;
  provider: Provider;
  entity: Entity;
  entity_id: string;
  op: 'upsert' | 'delete';
  attempts: number;
}

export interface Link {
  entity: Entity;
  entity_id: string;
  external_id: string;
  meta: Record<string, unknown>;
}

/** done: synced; retry: failed, one more attempt at next; held: not attempted, try again at next. */
export type Outcome = 'done' | 'retry' | 'held';

export interface Db {
  token(owner: string, provider: Provider): Promise<TokenRow | null>;
  /** Inserts or updates the connection; fields left out keep their value. */
  saveToken(row: Pick<TokenRow, 'owner' | 'provider'> & Partial<TokenRow> & { connected_at?: string }): Promise<void>;
  markBroken(owner: string, provider: Provider): Promise<void>;
  /** Keeps a consent round trip's nonce until it expires (oauth_states). */
  saveState(owner: string, provider: Provider, nonce: string, expiresAt: Date): Promise<void>;
  /** Takes a nonce back: true the first time within its lifetime, false for a replayed, expired or unknown one. */
  consumeState(owner: string, provider: Provider, nonce: string, now: Date): Promise<boolean>;
  claim(provider: Provider, limit: number): Promise<Job[]>;
  finish(id: number, outcome: Outcome, error: string | null, next: Date | null): Promise<void>;
  wake(provider: Provider): Promise<void>;
  forget(owner: string, provider: Provider): Promise<void>;
  /** A patient's or session's data (the domain object), or null once deleted. */
  record(owner: string, entity: Entity, id: string): Promise<Record<string, unknown> | null>;
  records(owner: string, entity: Entity): Promise<Record<string, unknown>[]>;
  settings(owner: string): Promise<Record<string, unknown> | null>;
  link(owner: string, provider: Provider, entity: Entity, id: string): Promise<Link | null>;
  links(owner: string, provider: Provider, entity: Entity): Promise<Link[]>;
  saveLink(owner: string, provider: Provider, link: Link): Promise<void>;
  deleteLink(owner: string, provider: Provider, entity: Entity, id: string): Promise<void>;
  hiddenEvents(owner: string): Promise<string[]>;
  importNotion(owner: string, config: Record<string, unknown>, patients: unknown[], sessions: unknown[], links: Link[]): Promise<void>;
  /** Accounts whose settings switch automatic email reminders on (reminders.emailAuto), with their settings data. */
  reminderOwners(): Promise<{ owner: string; settings: Record<string, unknown> }[]>;
  /** Her sessions dated from `from` to `to` (inclusive, 'YYYY-MM-DD') whose status is upcoming. */
  upcomingSessions(owner: string, from: string, to: string): Promise<Record<string, unknown>[]>;
  /** Marks a session reminded by email at `at`, only if it has no remindedAt yet; true when this call marked it. */
  /** Marks the session reminded only while it still is the upcoming appointment at `date` `time` the email named. */
  markReminded(owner: string, sessionId: string, at: Date, date: string, time: string): Promise<boolean>;
}

export interface Deps {
  env: (name: string) => string | undefined;
  db: Db;
  fetch: typeof fetch;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  /** The user the request's session belongs to, or null without a valid one. */
  user: (req: Request) => Promise<string | null>;
  /** Keeps work running after the response has gone (EdgeRuntime.waitUntil). */
  background: (work: Promise<unknown>) => void;
}

export type Handler = (req: Request, deps: Deps) => Promise<Response>;
