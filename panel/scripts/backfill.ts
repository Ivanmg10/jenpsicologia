import type { SupabaseClient } from '@supabase/supabase-js';
import { notionApi } from '../supabase/functions/_shared/config.ts';
import type { NotionConfig } from '../supabase/functions/_shared/contract.ts';
import { ProviderError } from '../supabase/functions/_shared/errors.ts';
import { notionAccess, type AccessDeps } from '../supabase/functions/_shared/notion/access.ts';
import { isGone, NotionApi } from '../supabase/functions/_shared/notion/api.ts';
import { localDateOf } from '../supabase/functions/_shared/notion/records.ts';
import { isIsoDate } from '../supabase/functions/_shared/time.ts';

// The one-time backfill of Patient.since (scripts/backfill-since.mjs). Notion imports before 2026-12 kept only the month
// of her "Primera sesión", so Pacientes sorted those patients by their first session in the panel. For each patient
// linked to a Notion page it reads that one property (the column her mapping names) and stores its day when the stored
// month is the same or a later one; a day already stored is hers and stays. It reads her token as the connector
// functions do (connector_tokens, renewed with the refresh token when Notion asks, so even a run that changes nothing
// may store a renewed token, as a sync does), with the project's secret key. It saves through connectors_set_since
// (migration 20261209120000), which queues nothing back to Notion, where the days came from. On a 429 it waits Notion's
// Retry-After once; a second one stops the run. What it returns are counts: nothing names a patient, an id or a date.

/** Why a patient keeps the since it has. */
export type Skip = 'notLinked' | 'pageGone' | 'noNotionDay' | 'hasDay' | 'later' | 'changedMeanwhile';
export type Decision = { since: string } | { skip: 'noNotionDay' | 'hasDay' | 'later' };

/**
 * What to store for a patient whose since is `stored`, given the day her Notion page names: that day, when it is a real
 * one and the stored value is nothing or a month alone that is not earlier than it. Never a later month.
 */
export function decide(stored: string | null, notionDay: string | null): Decision {
  if (!isIsoDate(notionDay)) return { skip: 'noNotionDay' };
  if (stored === null) return { since: notionDay };
  if (!/^\d{4}-\d{2}$/.test(stored)) return { skip: 'hasDay' };
  return notionDay.slice(0, 7) <= stored ? { since: notionDay } : { skip: 'later' };
}

export interface BackfillCounts {
  patients: number;
  /** With a linked Notion page. */
  linked: number;
  /** Linked pages whose property it read (fewer than linked when Notion stopped it). */
  read: number;
  /** Notion answered 429 twice in a row: the run stopped there. */
  rateLimited: boolean;
  /** Whose page holds a real day in the Primera sesión column. */
  withNotionDay: number;
  /** Would take their Notion day (the run without --yes changes nothing). */
  toChange: number;
  changed: number;
  skipped: Record<Skip, number>;
}

export interface BackfillOptions {
  /** false: read and count only. */
  apply: boolean;
  /** NOTION_CLIENT_ID and NOTION_CLIENT_SECRET, to renew her token if Notion asks; CONNECTORS_PROVIDER_URL in tests. */
  env: (name: string) => string | undefined;
  fetch?: typeof fetch;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
}

/** The longest wait for Notion's Retry-After before the one retry. */
export const MAX_RETRY_WAIT_MS = 30_000;

/** A call Notion answered 429 (rate limited) waits its Retry-After (at most 30 s, a second if it gives none) and runs once
 *  more; a second 429, like any other error, is thrown. https://developers.notion.com/reference/request-limits */
export async function retryOnceAfter429<T>(call: () => Promise<T>, sleep: (ms: number) => Promise<void>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (!isRateLimited(error)) throw error;
    await sleep(Math.min((error.retryAfter ?? 1) * 1000, MAX_RETRY_WAIT_MS));
    return call();
  }
}

const isRateLimited = (error: unknown): error is ProviderError => error instanceof ProviderError && error.status === 429;

/** Errors keep their Postgres code only: messages and details can quote row values. */
function ok<T>(result: { data: T; error: { code?: string } | null }): T {
  if (result.error) throw new Error(`database ${result.error.code ?? 'error'}`);
  return result.data;
}

/** PostgREST answers at most max_rows (1000, supabase/config.toml) per request. */
async function all<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { code?: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = ok(await query(from, from + 999)) ?? [];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

/** The token calls notionAccess makes, as supabase/functions/_shared/db.ts makes them. */
function tokenDb(admin: SupabaseClient): AccessDeps['db'] {
  return {
    token: async (owner, provider) => ok(await admin.from('connector_tokens').select('*').eq('owner', owner).eq('provider', provider).maybeSingle()),
    saveToken: async (row) => {
      ok(await admin.from('connector_tokens').upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'owner,provider' }));
    },
    markBroken: async (owner, provider) => {
      ok(await admin.from('connector_tokens').update({ broken_at: new Date().toISOString() }).eq('owner', owner).eq('provider', provider));
    },
  };
}

export async function backfillSince(admin: SupabaseClient, owner: string, options: BackfillOptions): Promise<BackfillCounts> {
  const fetcher = options.fetch ?? fetch;
  const now = options.now ?? (() => new Date());
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const db = tokenDb(admin);
  const mapping = ((await db.token(owner, 'notion'))?.config as NotionConfig | undefined)?.mapping;
  if (!mapping) throw new Error('This account has no Notion connection with an import');
  const column = mapping.patients.columns.since;
  if (!column) throw new Error('Her Notion mapping has no Primera sesión column');
  const api = new NotionApi(fetcher, notionApi(options.env), await notionAccess({ db, env: options.env, fetch: fetcher, now }, owner), sleep, now);

  const patients = await all<{ id: string; data: { since?: string | null }; updated_at: string }>((from, to) =>
    admin.from('patients').select('id, data, updated_at').eq('owner', owner).order('id').range(from, to),
  );
  const pages = new Map(
    (
      await all<{ entity_id: string; external_id: string }>((from, to) =>
        admin.from('external_links').select('entity_id, external_id').eq('owner', owner).eq('provider', 'notion').eq('entity', 'patient').order('entity_id').range(from, to),
      )
    ).map((l) => [l.entity_id, l.external_id]),
  );

  const counts: BackfillCounts = {
    patients: patients.length,
    linked: patients.filter((p) => pages.has(p.id)).length,
    read: 0,
    rateLimited: false,
    withNotionDay: 0,
    toChange: 0,
    changed: 0,
    skipped: { notLinked: 0, pageGone: 0, noNotionDay: 0, hasDay: 0, later: 0, changedMeanwhile: 0 },
  };
  for (const patient of patients) {
    const pageId = pages.get(patient.id);
    if (!pageId) {
      counts.skipped.notLinked++;
      continue;
    }
    let value;
    try {
      value = await retryOnceAfter429(() => api.pageProperty(pageId, column.id), sleep);
    } catch (error) {
      if (isRateLimited(error)) {
        counts.rateLimited = true;
        break;
      }
      if (!isGone(error)) throw error;
      counts.skipped.pageGone++;
      continue;
    }
    counts.read++;
    const day = localDateOf(value, mapping.timeZone);
    if (isIsoDate(day)) counts.withNotionDay++;
    const decision = decide(patient.data.since ?? null, day);
    if ('skip' in decision) {
      counts.skipped[decision.skip]++;
      continue;
    }
    counts.toChange++;
    if (!options.apply) continue;
    // Only over the record as it was read: a save from the panel since then wins, and is counted.
    const saved = ok(await admin.rpc('connectors_set_since', { p_owner: owner, p_id: patient.id, p_since: decision.since, p_updated_at: patient.updated_at }));
    if (saved === true) counts.changed++;
    else counts.skipped.changedMeanwhile++;
  }
  return counts;
}
