// Test doubles for the connector unit tests: an in-memory Db, a fetch that answers from recorded responses, and Deps.

import type { Provider } from './contract.ts';
import type { Db, Deps, Entity, Job, Link, Outcome, TokenRow } from './types.ts';

export const OWNER = '00000000-0000-4000-8000-00000000000a';

export function memoryDb() {
  const tokens = new Map<string, TokenRow>();
  const states = new Map<string, { owner: string; provider: Provider; expiresAt: Date }>();
  const links = new Map<string, Link>();
  const records = new Map<string, Record<string, unknown>>();
  const settings = new Map<string, Record<string, unknown>>();
  const hidden: string[] = [];
  const queue: Job[] = [];
  const finished: { id: number; outcome: Outcome; error: string | null; next: Date | null }[] = [];
  const woke: Provider[] = [];
  const forgotten: Provider[] = [];
  const imports: { config: Record<string, unknown>; patients: unknown[]; sessions: unknown[]; links: Link[] }[] = [];
  const key = (...parts: string[]) => parts.join('/');
  const db: Db = {
    async token(owner, provider) {
      return tokens.get(key(owner, provider)) ?? null;
    },
    async saveToken(row) {
      const before = tokens.get(key(row.owner, row.provider));
      tokens.set(key(row.owner, row.provider), { refresh_token: null, expires_at: null, account: null, config: {}, broken_at: null, ...before, ...row } as TokenRow);
    },
    async markBroken(owner, provider) {
      const row = tokens.get(key(owner, provider));
      if (row) row.broken_at = new Date().toISOString();
    },
    async saveState(owner, provider, nonce, expiresAt) {
      states.set(nonce, { owner, provider, expiresAt });
    },
    async consumeState(owner, provider, nonce, now) {
      const saved = states.get(nonce);
      states.delete(nonce);
      return !!saved && saved.owner === owner && saved.provider === provider && saved.expiresAt > now;
    },
    async claim(_provider, limit) {
      return queue.splice(0, limit);
    },
    async finish(id, outcome, error, next) {
      finished.push({ id, outcome, error, next });
    },
    async wake(provider) {
      woke.push(provider);
    },
    async forget(_owner, provider) {
      forgotten.push(provider);
    },
    async record(owner, entity, id) {
      return records.get(key(owner, entity, id)) ?? null;
    },
    async records(owner, entity) {
      return [...records].filter(([k]) => k.startsWith(key(owner, entity) + '/')).map(([, v]) => v);
    },
    async settings(owner) {
      return settings.get(owner) ?? null;
    },
    async link(owner, provider, entity, id) {
      return links.get(key(owner, provider, entity, id)) ?? null;
    },
    async links(owner, provider, entity) {
      return [...links].filter(([k]) => k.startsWith(key(owner, provider, entity) + '/')).map(([, v]) => v);
    },
    async saveLink(owner, provider, link) {
      links.set(key(owner, provider, link.entity, link.entity_id), structuredClone(link));
    },
    async deleteLink(owner, provider, entity, id) {
      links.delete(key(owner, provider, entity, id));
    },
    async hiddenEvents() {
      return hidden;
    },
    async importNotion(_owner, config, patients, sessions, importedLinks) {
      imports.push({ config, patients, sessions, links: importedLinks });
    },
    async reminderOwners() {
      return [...settings].filter(([, s]) => (s.reminders as { emailAuto?: unknown } | undefined)?.emailAuto === true).map(([owner, s]) => ({ owner, settings: s }));
    },
    async upcomingSessions(owner, from, to) {
      return [...records]
        .filter(([k]) => k.startsWith(key(owner, 'session') + '/'))
        .map(([, v]) => v)
        .filter((s) => s.status === 'upcoming' && String(s.date) >= from && String(s.date) <= to);
    },
    async markReminded(owner, sessionId, at, date, time) {
      const session = records.get(key(owner, 'session', sessionId));
      if (!session || session.remindedAt || session.date !== date || session.time !== time || session.status !== 'upcoming') return false;
      records.set(key(owner, 'session', sessionId), { ...session, remindedAt: at.toISOString(), reminderChannel: 'email' });
      return true;
    },
  };
  return {
    db,
    tokens,
    states,
    links,
    settings,
    hidden,
    queue,
    finished,
    woke,
    forgotten,
    imports,
    put(entity: Entity, data: Record<string, unknown> & { id: string }, owner = OWNER) {
      records.set(key(owner, entity, data.id), data);
    },
    drop(entity: Entity, id: string, owner = OWNER) {
      records.delete(key(owner, entity, id));
    },
    link(provider: Provider, entity: Entity, id: string, owner = OWNER) {
      return links.get(key(owner, provider, entity, id));
    },
    get(entity: Entity, id: string, owner = OWNER) {
      return records.get(key(owner, entity, id));
    },
  };
}

export interface Call {
  method: string;
  url: URL;
  headers: Headers;
  body: unknown;
}

type Reply = Response | ((call: Call) => Response);
interface Route {
  method: string;
  path: RegExp;
  reply: Reply;
  /** Answers this many calls, then lets later routes answer; unlimited when left out. */
  times?: number;
}

export const reply = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  status === 204 ? new Response(null, { status }) : new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

/** A fetch that answers from recorded responses by method and path, and keeps every call. */
export function providers(routes: Route[]) {
  const calls: Call[] = [];
  const left = routes.map((r) => r.times ?? Infinity);
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const raw = init?.body;
    const text = typeof raw === 'string' ? raw : undefined;
    let body: unknown = text;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = Object.fromEntries(new URLSearchParams(text));
      }
    }
    const call: Call = { method, url, headers: new Headers(init?.headers), body };
    calls.push(call);
    const index = routes.findIndex((r, i) => left[i] > 0 && r.method === method && r.path.test(url.pathname));
    if (index === -1) throw new Error(`unexpected ${method} ${url.pathname}`);
    left[index]--;
    const r = routes[index].reply;
    return typeof r === 'function' ? r(call) : r.clone();
  }) as typeof fetch;
  return { fetch: fetcher, calls };
}

export const ENV: Record<string, string> = {
  SUPABASE_URL: 'https://ref.supabase.co',
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_test' }),
  PANEL_URL: 'https://panel.example.test/panel',
  OAUTH_STATE_SECRET: 'state-secret-for-tests-only-0123456789',
  GOOGLE_CLIENT_ID: 'google-client',
  GOOGLE_CLIENT_SECRET: 'google-secret',
  NOTION_CLIENT_ID: 'notion-client',
  NOTION_CLIENT_SECRET: 'notion-secret',
};

export function testDeps(over: Partial<Deps> & { db: Db }): Deps & { pending: Promise<unknown>[] } {
  const pending: Promise<unknown>[] = [];
  let clock = Date.parse('2026-11-24T09:00:00Z');
  return {
    env: (name) => ENV[name],
    fetch: providers([]).fetch,
    now: () => new Date(clock),
    sleep: async (ms) => {
      clock += ms;
    },
    user: async (req) => (req.headers.get('authorization') === 'Bearer her-session' ? OWNER : null),
    background: (work) => pending.push(work),
    pending,
    ...over,
  };
}

export const post = (path: string, body?: unknown, headers: Record<string, string> = { authorization: 'Bearer her-session' }) =>
  new Request(`https://ref.supabase.co/functions/v1/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
