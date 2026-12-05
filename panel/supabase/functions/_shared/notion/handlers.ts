// The Notion functions. Each supabase/functions/<name>/index.ts serves one of these.

import {
  type ConnectOutcome,
  type ImportResult,
  type NotionConfig,
  type NotionDataSource,
  type NotionMapping,
  patientColumnTypes,
  paymentMethodsIn,
  requiredPatientFields,
  requiredSessionFields,
  sessionColumnTypes,
} from '../contract.ts';
import { functionsUrl, notionApi, panelUrl, secret } from '../config.ts';
import { drainQueue } from '../drain.ts';
import { HttpError } from '../errors.ts';
import { drainHandler, logFailure, panelHandler, readJson } from '../http.ts';
import { signState, verifyState } from '../state.ts';
import type { Deps, Handler, Job } from '../types.ts';
import { notionAccess, notionClient } from './access.ts';
import { NotionApi } from './api.ts';
import { planImport } from './importer.ts';
import { consentUrl, exchangeCode, revokeToken } from './oauth.ts';
import type { Modality, PatientData, SessionData } from './records.ts';
import { addPanelColumn, type NotionContext, syncNotionRecord } from './sync.ts';

const redirectUri = (deps: Deps) => `${functionsUrl(deps.env)}/notion-callback`;

async function apiFor(deps: Deps, owner: string): Promise<NotionApi> {
  return new NotionApi(deps.fetch, notionApi(deps.env), await notionAccess(deps, owner), deps.sleep, deps.now);
}

/** notion-connect: the consent URL (she picks the pages to share there), its state signed and bound to her. */
export const notionConnect: Handler = panelHandler('notion-connect', async (_req, deps, user) => {
  const { state, nonce, expiresAt } = await signState(secret(deps.env, 'OAUTH_STATE_SECRET'), user, 'notion', deps.now());
  await deps.db.saveState(user, 'notion', nonce, expiresAt);
  return { url: consentUrl(notionApi(deps.env), notionClient(deps.env), redirectUri(deps), state) };
});

/** notion-callback: Notion sends her browser here after consent. Stores the tokens and returns her to the panel. */
export const notionCallback: Handler = async (req, deps) => {
  const back = (outcome: ConnectOutcome) => Response.redirect(`${panelUrl(deps.env)}/ajustes/conexiones/notion?notion=${outcome}`, 303);
  try {
    const params = new URL(req.url).searchParams;
    const state = await verifyState(secret(deps.env, 'OAUTH_STATE_SECRET'), params.get('state') ?? '', 'notion', deps.now());
    if (!state.ok) return back(state.reason === 'expired' ? 'caducado' : 'error');
    // Single use: a consent link that already came back (or a copy of it) connects nothing.
    if (!(await deps.db.consumeState(state.user, 'notion', state.nonce, deps.now()))) return back('caducado');
    if (params.get('error')) return back(params.get('error') === 'access_denied' ? 'cancelado' : 'error');
    const code = params.get('code');
    if (!code) return back('error');
    const tokens = await exchangeCode(deps.fetch, notionApi(deps.env), notionClient(deps.env), code, redirectUri(deps));
    // Reconnecting the same workspace keeps her mapping, so Panel → Notion carries on; another workspace starts afresh.
    const before = await deps.db.token(state.user, 'notion');
    const kept = before?.config as NotionConfig | undefined;
    const config: NotionConfig = kept?.workspaceId === tokens.workspace_id ? kept : { workspaceId: tokens.workspace_id };
    await deps.db.saveToken({
      owner: state.user,
      provider: 'notion',
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token ?? null,
      expires_at: tokens.expires_in ? new Date(deps.now().getTime() + tokens.expires_in * 1000).toISOString() : null,
      account: tokens.workspace_name ?? null,
      config: config as Record<string, unknown>,
      broken_at: null,
      connected_at: deps.now().toISOString(),
    });
    await deps.db.wake('notion');
    return back('conectado');
  } catch (error) {
    logFailure('notion-callback', error);
    return back('error');
  }
};

/** notion-databases: the databases she shared, with their columns, for choosing Pacientes, Sesiones and the mapping. */
export const notionDatabases: Handler = panelHandler('notion-databases', async (_req, deps, user): Promise<NotionDataSource[]> => {
  return (await apiFor(deps, user)).dataSources();
});

function validTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== 'string' || !timeZone) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Her mapping against the data sources as they are now: columns that exist, of a type the field can read. */
async function checkMapping(api: NotionApi, mapping: NotionMapping): Promise<NotionMapping> {
  if (!validTimeZone(mapping?.timeZone) || !mapping.patients?.dataSourceId || !mapping.sessions?.dataSourceId) throw new HttpError(400, 'mapping');
  const [patients, sessions] = await Promise.all([api.dataSource(mapping.patients.dataSourceId), api.dataSource(mapping.sessions.dataSourceId)]);
  const fix = <F extends string>(columns: Partial<Record<F, { id: string }>>, types: Record<F, string[]>, required: F[], source: typeof patients) => {
    const out: Partial<Record<F, { id: string; name: string; type: string }>> = {};
    for (const [field, column] of Object.entries(columns) as [F, { id: string } | undefined][]) {
      if (!column) continue;
      const found = source.properties.find((p) => p.id === column.id);
      if (!found || !types[field]?.includes(found.type)) throw new HttpError(400, 'mapping');
      out[field] = { id: found.id, name: found.name, type: found.type };
    }
    if (required.some((field) => !out[field])) throw new HttpError(400, 'mapping');
    return out;
  };
  const checked: NotionMapping = {
    ...mapping,
    patients: { ...mapping.patients, columns: fix(mapping.patients.columns, patientColumnTypes, requiredPatientFields, patients) },
    sessions: { ...mapping.sessions, columns: fix(mapping.sessions.columns, sessionColumnTypes, requiredSessionFields, sessions) },
  };
  // Sesiones' Pacientes column has to point at the Pacientes she chose, or no session finds its patient.
  if (sessions.relations[checked.sessions.columns.patient!.id] !== patients.id) throw new HttpError(400, 'relation');
  return checked;
}

/** notion-import: reads both databases through her mapping and imports what the panel lacks. Re-runs double nothing. */
export const notionImport: Handler = panelHandler('notion-import', async (req, deps, user): Promise<ImportResult> => {
  const { mapping } = await readJson<{ mapping: NotionMapping }>(req);
  const api = await apiFor(deps, user);
  const checked = await checkMapping(api, mapping);
  const patientPages = await api.query(checked.patients.dataSourceId);
  const sessionPages = await api.query(checked.sessions.dataSourceId);
  const settings = (await deps.db.settings(user)) ?? {};
  const prices = settings.prices as Record<Modality, number> | undefined;
  if (!prices || !Number.isFinite(prices.online) || !Number.isFinite(prices.inPerson)) throw new HttpError(409, 'settings');
  const plan = await planImport({
    mapping: checked,
    patientPages,
    sessionPages,
    patients: (await deps.db.records(user, 'patient')) as unknown as PatientData[],
    sessions: (await deps.db.records(user, 'session')) as unknown as SessionData[],
    links: [...(await deps.db.links(user, 'notion', 'patient')), ...(await deps.db.links(user, 'notion', 'session'))],
    prices,
    reportPrice: Number.isFinite((settings.prices as { report?: unknown } | undefined)?.report) ? ((settings.prices as { report: number }).report) : null,
    methods: paymentMethodsIn(settings),
    billedOutsideUntil: typeof settings.billedOutsideUntil === 'string' ? settings.billedOutsideUntil : null,
    now: deps.now(),
  });
  const before = ((await deps.db.token(user, 'notion'))?.config ?? {}) as NotionConfig;
  const config: NotionConfig = {
    ...before,
    mapping: plan.mapping,
    importedAt: deps.now().toISOString(),
    result: { patients: plan.result.patients, sessions: plan.result.sessions, duplicates: plan.result.duplicates, review: plan.result.review.length },
  };
  await deps.db.importNotion(user, config as Record<string, unknown>, plan.patients, plan.sessions, plan.links);
  return plan.result;
});

/** notion-disconnect: revokes the token at Notion and forgets the connection. */
export const notionDisconnect: Handler = panelHandler('notion-disconnect', async (_req, deps, user) => {
  const row = await deps.db.token(user, 'notion');
  if (row) {
    await revokeToken(deps.fetch, notionApi(deps.env), notionClient(deps.env), row.access_token).catch((error) => logFailure('notion-disconnect', error));
  }
  await deps.db.forget(user, 'notion');
  return { ok: true };
});

/** notion-drain: woken by pg_net and pg_cron; writes each queued patient or session to its page. */
export const notionDrain: Handler = drainHandler('notion-drain', async (deps) => {
  const contexts = new Map<string, Promise<NotionContext>>();
  const contextFor = (owner: string) => {
    let context = contexts.get(owner);
    if (!context) {
      context = (async () => {
        const config = ((await deps.db.token(owner, 'notion'))?.config ?? {}) as NotionConfig;
        if (!config.mapping) throw new HttpError(409, 'mapping');
        const methods = paymentMethodsIn((await deps.db.settings(owner)) ?? {});
        const api = await apiFor(deps, owner);
        const columns = new Map<string, Promise<void>>();
        const panelColumn = (dataSourceId: string) => {
          let added = columns.get(dataSourceId);
          if (!added) {
            added = addPanelColumn(api, dataSourceId);
            added.catch(() => columns.delete(dataSourceId));
            columns.set(dataSourceId, added);
          }
          return added;
        };
        return { owner, db: deps.db, api, mapping: config.mapping, methods, panelColumn };
      })();
      context.catch(() => contexts.delete(owner));
      contexts.set(owner, context);
    }
    return context;
  };
  return drainQueue('notion', deps.db, async (job: Job) => syncNotionRecord(job, await contextFor(job.owner)), deps.now);
});
