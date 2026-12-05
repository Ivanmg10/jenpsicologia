import { describe, expect, it } from 'vitest';
import * as n from '../fixtures/notion.ts';
import { memoryDb, OWNER, post, providers, reply, testDeps } from '../testing.ts';
import { notionCallback, notionConnect, notionDatabases, notionImport } from './handlers.ts';

const notionRoutes = () => [
  { method: 'GET', path: new RegExp(`/data_sources/${n.PATIENTS_DS}$`), reply: reply(n.patientsSource) },
  { method: 'GET', path: new RegExp(`/data_sources/${n.SESSIONS_DS}$`), reply: reply(n.sessionsSource) },
  { method: 'POST', path: new RegExp(`/data_sources/${n.PATIENTS_DS}/query$`), reply: reply(n.queryResponse(n.patientPages)) },
  { method: 'POST', path: new RegExp(`/data_sources/${n.SESSIONS_DS}/query$`), reply: reply(n.queryResponse(n.sessionPages.slice(0, 5), 'cursor-2')), times: 1 },
  { method: 'POST', path: new RegExp(`/data_sources/${n.SESSIONS_DS}/query$`), reply: reply(n.queryResponse(n.sessionPages.slice(5))) },
];

async function connected() {
  const m = memoryDb();
  await m.db.saveToken({ owner: OWNER, provider: 'notion', access_token: 'ntn', refresh_token: 'nrt', config: { workspaceId: n.tokenResponse.workspace_id } });
  m.settings.set(OWNER, { prices: { online: 5500, inPerson: 4500 } });
  return m;
}

describe('notion-connect and notion-callback', () => {
  it('takes a state once: a replayed return is refused and exchanges nothing', async () => {
    const m = memoryDb();
    const consent = new URL(((await (await notionConnect(post('notion-connect'), testDeps({ db: m.db }))).json()) as { url: string }).url);
    const p = providers([{ method: 'POST', path: /\/oauth\/token$/, reply: reply(n.tokenResponse) }]);
    const back = async () => (await notionCallback(new Request(`https://ref.supabase.co/functions/v1/notion-callback?code=c&state=${consent.searchParams.get('state')}`), testDeps({ db: m.db, fetch: p.fetch }))).headers.get('location');
    expect(await back()).toMatch(/notion=conectado$/);
    m.tokens.clear();
    expect(await back()).toMatch(/notion=caducado$/);
    expect(p.calls).toHaveLength(1);
    expect(m.tokens.size).toBe(0);
  });

  it('sends her to Notion to pick what to share, and stores the tokens server-side on return', async () => {
    const m = memoryDb();
    const consent = new URL(((await (await notionConnect(post('notion-connect'), testDeps({ db: m.db }))).json()) as { url: string }).url);
    expect(consent.origin + consent.pathname).toBe('https://api.notion.com/v1/oauth/authorize');
    expect(Object.fromEntries(consent.searchParams)).toMatchObject({ client_id: 'notion-client', response_type: 'code', owner: 'user', redirect_uri: 'https://ref.supabase.co/functions/v1/notion-callback' });
    const p = providers([{ method: 'POST', path: /\/oauth\/token$/, reply: reply(n.tokenResponse) }]);
    const back = await notionCallback(new Request(`https://ref.supabase.co/functions/v1/notion-callback?code=c&state=${consent.searchParams.get('state')}`), testDeps({ db: m.db, fetch: p.fetch }));
    expect(back.headers.get('location')).toBe('https://panel.example.test/panel/ajustes/conexiones/notion?notion=conectado');
    expect(p.calls[0].headers.get('authorization')).toBe(`Basic ${btoa('notion-client:notion-secret')}`);
    expect(p.calls[0].body).toEqual({ grant_type: 'authorization_code', code: 'c', redirect_uri: 'https://ref.supabase.co/functions/v1/notion-callback' });
    expect(m.tokens.get(`${OWNER}/notion`)).toMatchObject({ access_token: 'ntn_test_access', refresh_token: 'nrt_test_refresh', account: 'Edén Psicología', config: { workspaceId: n.tokenResponse.workspace_id } });
  });

  it('keeps her mapping when she reconnects the same workspace', async () => {
    const m = await connected();
    await m.db.saveToken({ owner: OWNER, provider: 'notion', access_token: 'ntn', config: { workspaceId: n.tokenResponse.workspace_id, mapping: n.mapping } });
    const consent = new URL(((await (await notionConnect(post('notion-connect'), testDeps({ db: m.db }))).json()) as { url: string }).url);
    const p = providers([{ method: 'POST', path: /\/oauth\/token$/, reply: reply(n.tokenResponse) }]);
    await notionCallback(new Request(`https://ref.supabase.co/functions/v1/notion-callback?code=c&state=${consent.searchParams.get('state')}`), testDeps({ db: m.db, fetch: p.fetch }));
    expect(m.tokens.get(`${OWNER}/notion`)?.config.mapping).toEqual(n.mapping);
  });
});

describe('notion-databases and notion-import', () => {
  it('lists what she shared with each column and its options', async () => {
    const m = await connected();
    const p = providers([{ method: 'POST', path: /\/search$/, reply: reply(n.searchResponse) }]);
    const sources = (await (await notionDatabases(post('notion-databases'), testDeps({ db: m.db, fetch: p.fetch }))).json()) as { title: string; properties: { name: string; options?: string[] }[] }[];
    expect(sources.map((s) => s.title)).toEqual(['Pacientes', 'Sesiones Mensuales']);
    expect(sources[1].properties.find((c) => c.name === 'Pagado')?.options).toEqual(['Efectivo', 'Transferencia', 'Bizum', 'Tarjeta']);
    expect(p.calls[0].body).toEqual({ filter: { property: 'object', value: 'data_source' }, page_size: 100 });
  });

  it('imports through every page of both databases in one write, and keeps her mapping', async () => {
    const m = await connected();
    const p = providers(notionRoutes());
    const response = await notionImport(post('notion-import', { mapping: n.mapping }), testDeps({ db: m.db, fetch: p.fetch }));
    const result = (await response.json()) as { patients: number; sessions: number; duplicates: number; review: unknown[] };
    expect([result.patients, result.sessions, result.duplicates, result.review.length]).toEqual([3, 4, 0, 6]);
    expect(p.calls.filter((c) => c.url.pathname.endsWith(`${n.SESSIONS_DS}/query`)).map((c) => (c.body as { start_cursor?: string }).start_cursor)).toEqual([undefined, 'cursor-2']);
    expect(m.imports).toHaveLength(1);
    expect(m.imports[0].config).toMatchObject({ workspaceId: n.tokenResponse.workspace_id, result: { patients: 3, sessions: 4, duplicates: 0, review: 6 } });
    expect((m.imports[0].config.mapping as typeof n.mapping).sessions.modalityText.online).toBe('Cita online');
  });

  it('refuses a mapping whose columns are not in her databases, or a relation to another database', async () => {
    const m = await connected();
    const bad = { ...n.mapping, patients: { ...n.mapping.patients, columns: { ...n.mapping.patients.columns, dni: { id: 'nope', name: 'DNI', type: 'rich_text' } } } };
    expect((await notionImport(post('notion-import', { mapping: bad }), testDeps({ db: m.db, fetch: providers(notionRoutes()).fetch }))).status).toBe(400);
    const missing = { ...n.mapping, sessions: { ...n.mapping.sessions, columns: { ...n.mapping.sessions.columns, date: undefined } } };
    expect((await notionImport(post('notion-import', { mapping: missing }), testDeps({ db: m.db, fetch: providers(notionRoutes()).fetch }))).status).toBe(400);
    const elsewhere = [{ ...notionRoutes()[0] }, { method: 'GET', path: new RegExp(`/data_sources/${n.SESSIONS_DS}$`), reply: reply({ ...n.sessionsSource, properties: { ...n.sessionsSource.properties, Pacientes: { ...n.sessionsSource.properties.Pacientes, relation: { data_source_id: 'other' } } } }) }];
    const response = await notionImport(post('notion-import', { mapping: n.mapping }), testDeps({ db: m.db, fetch: providers(elsewhere).fetch }));
    expect([response.status, await response.json()]).toEqual([400, { error: 'relation' }]);
    expect(m.imports).toHaveLength(0);
  });
});
