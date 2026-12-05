// Db over PostgREST with the project's secret key (Edge Functions only; RLS does not apply, so every query names
// the owner). Errors keep their Postgres code only: messages and details can quote row values.

import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { drainKeys, secret } from './config.ts';
import { DbError } from './errors.ts';
import type { Db, Deps, Entity, Link, TokenRow } from './types.ts';

const table = (entity: Entity) => (entity === 'patient' ? 'patients' : 'sessions');
/** PostgREST answers at most max_rows (1000, supabase/config.toml) per request: read long lists in pages. */
const PAGE = 1000;

function ok<T>(result: { data: T; error: { code?: string } | null }): T {
  if (result.error) throw new DbError(result.error.code);
  return result.data;
}

export function supabaseDb(env: Deps['env']) {
  const [key] = drainKeys(env);
  const sb = createClient(secret(env, 'SUPABASE_URL'), key, { auth: { persistSession: false, autoRefreshToken: false } });

  async function all<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { code?: string } | null }>): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const rows = ok(await query(from, from + PAGE - 1)) ?? [];
      out.push(...rows);
      if (rows.length < PAGE) return out;
    }
  }

  const db: Db = {
    async token(owner, provider) {
      return ok(await sb.from('connector_tokens').select('*').eq('owner', owner).eq('provider', provider).maybeSingle()) as TokenRow | null;
    },
    async saveToken(row) {
      ok(await sb.from('connector_tokens').upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'owner,provider' }));
    },
    async markBroken(owner, provider) {
      ok(await sb.from('connector_tokens').update({ broken_at: new Date().toISOString() }).eq('owner', owner).eq('provider', provider));
    },
    async saveState(owner, provider, nonce, expiresAt) {
      ok(await sb.from('oauth_states').insert({ owner, provider, nonce, expires_at: expiresAt.toISOString() }));
    },
    async consumeState(owner, provider, nonce, now) {
      // One statement: of two returns racing with the same state, only one deletes the row.
      const taken = ok(await sb.from('oauth_states').delete().eq('nonce', nonce).eq('owner', owner).eq('provider', provider).gt('expires_at', now.toISOString()).select('nonce'));
      return (taken ?? []).length === 1;
    },
    async claim(provider, limit) {
      return ok(await sb.rpc('connectors_claim', { p_provider: provider, p_limit: limit })) ?? [];
    },
    async finish(id, outcome, error, next) {
      ok(await sb.rpc('connectors_finish', { p_id: id, p_outcome: outcome, p_error: error, p_next_at: next?.toISOString() ?? null }));
    },
    async wake(provider) {
      ok(await sb.rpc('connectors_wake', { p_provider: provider }));
    },
    async forget(owner, provider) {
      ok(await sb.rpc('connectors_forget', { p_owner: owner, p_provider: provider }));
    },
    async record(owner, entity, id) {
      const row = ok(await sb.from(table(entity)).select('data').eq('owner', owner).eq('id', id).maybeSingle()) as { data: Record<string, unknown> } | null;
      return row?.data ?? null;
    },
    async records(owner, entity) {
      const rows = await all<{ data: Record<string, unknown> }>((from, to) => sb.from(table(entity)).select('data').eq('owner', owner).order('id').range(from, to));
      return rows.map((r) => r.data);
    },
    async settings(owner) {
      const row = ok(await sb.from('settings').select('data').eq('owner', owner).maybeSingle()) as { data: Record<string, unknown> } | null;
      return row?.data ?? null;
    },
    async link(owner, provider, entity, id) {
      return ok(
        await sb.from('external_links').select('entity, entity_id, external_id, meta').eq('owner', owner).eq('provider', provider).eq('entity', entity).eq('entity_id', id).maybeSingle(),
      ) as Link | null;
    },
    async links(owner, provider, entity) {
      return all<Link>((from, to) =>
        sb.from('external_links').select('entity, entity_id, external_id, meta').eq('owner', owner).eq('provider', provider).eq('entity', entity).order('entity_id').range(from, to),
      );
    },
    async saveLink(owner, provider, link) {
      ok(await sb.from('external_links').upsert({ owner, provider, ...link, updated_at: new Date().toISOString() }, { onConflict: 'owner,provider,entity,entity_id' }));
    },
    async deleteLink(owner, provider, entity, id) {
      ok(await sb.from('external_links').delete().eq('owner', owner).eq('provider', provider).eq('entity', entity).eq('entity_id', id));
    },
    async hiddenEvents(owner) {
      const rows = await all<{ event_id: string }>((from, to) => sb.from('calendar_hidden').select('event_id').eq('owner', owner).order('event_id').range(from, to));
      return rows.map((r) => r.event_id);
    },
    async importNotion(owner, config, patients, sessions, links) {
      ok(await sb.rpc('connectors_import', { p_owner: owner, p_config: config, p_patients: patients, p_sessions: sessions, p_links: links }));
    },
    async reminderOwners() {
      const rows = await all<{ owner: string; data: Record<string, unknown> }>((from, to) =>
        sb.from('settings').select('owner, data').eq('data->reminders->>emailAuto', 'true').order('owner').range(from, to),
      );
      return rows.map((r) => ({ owner: r.owner, settings: r.data }));
    },
    async upcomingSessions(owner, from, to) {
      const rows = await all<{ data: Record<string, unknown>; updated_at: string }>((first, last) =>
        sb.from('sessions').select('data, updated_at').eq('owner', owner).gte('date', from).lte('date', to).eq('data->>status', 'upcoming').order('id').range(first, last),
      );
      // updated_at rides along: a session moved and moved back is a new reminder, not a repeat of the first (Idempotency-Key).
      return rows.map((r) => ({ ...r.data, updatedAt: r.updated_at }));
    },
    async markReminded(owner, sessionId, at, date, time) {
      return ok(await sb.rpc('reminders_mark_sent', { p_owner: owner, p_session_id: sessionId, p_at: at.toISOString(), p_date: date, p_time: time })) === true;
    },
  };

  /** The signed-in user a request's bearer token belongs to (Auth checks it), or null. */
  async function user(req: Request): Promise<string | null> {
    const jwt = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!jwt) return null;
    const { data, error } = await sb.auth.getUser(jwt);
    return error ? null : (data.user?.id ?? null);
  }

  return { db, user };
}
