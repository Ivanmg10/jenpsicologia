import { describe, expect, it } from 'vitest';
import { builtInPaymentMethods } from '../contract.ts';
import * as n from '../fixtures/notion.ts';
import { memoryDb, OWNER, providers, reply } from '../testing.ts';
import type { Job } from '../types.ts';
import { NotionApi } from './api.ts';
import { addPanelColumn, syncNotionRecord } from './sync.ts';

const job = (entity: 'patient' | 'session', id: string): Job => ({ id: 1, owner: OWNER, provider: 'notion', entity, entity_id: id, op: 'upsert', attempts: 0 });

function setup(routes: Parameters<typeof providers>[0]) {
  const m = memoryDb();
  m.put('patient', { id: 'p1', number: 1, name: 'Lucía Fernández Ortega', status: 'active', dni: '11111111H', modality: 'online', priceCents: 6000, defaultPayment: null, since: '2025-03' });
  m.put('session', { id: 's1', patientId: 'p1', date: '2026-11-25', time: '10:00', modality: 'online', priceCents: 6000, status: 'upcoming', payment: null, source: 'panel' });
  // Any lookup by the panel's id a test does not answer itself finds nothing.
  const p = providers([...routes, { method: 'POST', path: /\/query$/, reply: reply(n.queryResponse([])) }]);
  let t = 0;
  const columns: string[] = [];
  const api = new NotionApi(p.fetch, 'https://api.notion.com/v1', { token: async () => 'ntn', renew: async () => 'ntn' }, async (ms) => void (t += ms), () => new Date(t));
  const ctx = { owner: OWNER, db: m.db, api, mapping: n.mapping, methods: builtInPaymentMethods, panelColumn: async (ds: string) => void columns.push(ds) };
  return { m, p, ctx, columns, sync: (entity: 'patient' | 'session', id: string) => syncNotionRecord(job(entity, id), ctx) };
}

const created = (id: string) => reply({ object: 'page', id });

describe('the panel id column', () => {
  it('is added to a data source that lacks it, and left alone where it is', async () => {
    const withColumn = { ...n.patientsSource, properties: { ...n.patientsSource.properties, 'ID del panel': { id: 'pId', name: 'ID del panel', type: 'rich_text', rich_text: {} } } };
    for (const [source, patched] of [[n.patientsSource, true], [withColumn, false]] as const) {
      const p = providers([
        { method: 'GET', path: /\/data_sources\//, reply: reply(source) },
        { method: 'PATCH', path: /\/data_sources\//, reply: reply(withColumn) },
      ]);
      await addPanelColumn(new NotionApi(p.fetch, 'https://api.notion.com/v1', { token: async () => 'ntn', renew: async () => 'ntn' }, async () => {}, () => new Date(0)), n.PATIENTS_DS);
      expect(p.calls.map((c) => c.method)).toEqual(patched ? ['GET', 'PATCH'] : ['GET']);
      if (patched) expect(p.calls[1].body).toEqual({ properties: { 'ID del panel': { name: 'ID del panel', type: 'rich_text', rich_text: {} } } });
    }
  });
});

describe('notion-drain, one record', () => {
  it('creates the patient page first for a new session, then the session page with the relation', async () => {
    const { m, p, sync } = setup([
      { method: 'POST', path: /\/pages$/, reply: created(n.page(1)), times: 1 },
      { method: 'POST', path: /\/pages$/, reply: created(n.page(11)) },
    ]);
    await sync('session', 's1');
    const creates = p.calls.filter((c) => c.url.pathname.endsWith('/pages'));
    expect(creates.map((c) => (c.body as { parent: { data_source_id: string } }).parent.data_source_id)).toEqual([n.PATIENTS_DS, n.SESSIONS_DS]);
    expect((creates[1].body as { properties: Record<string, unknown> }).properties.tPac).toEqual({ relation: [{ id: n.page(1) }] });
    // Each page carries the panel's id, which a retry looks up first.
    expect(creates.map((c) => (c.body as { properties: Record<string, unknown> }).properties['ID del panel'])).toEqual(['p1', 's1'].map((id) => ({ rich_text: [{ text: { content: id } }] })));
    expect(p.calls.every((c) => c.headers.get('notion-version') === '2026-03-11')).toBe(true);
    expect([m.link('notion', 'patient', 'p1')?.external_id, m.link('notion', 'session', 's1')?.external_id]).toEqual([n.page(1), n.page(11)]);
  });

  it('writes an informe to her Sesiones database as a row whose Tipo says Informe', async () => {
    const { m, p, sync } = setup([
      { method: 'POST', path: /\/pages$/, reply: created(n.page(1)), times: 1 },
      { method: 'POST', path: /\/pages$/, reply: created(n.page(12)) },
    ]);
    m.put('session', { id: 'inf', patientId: 'p1', kind: 'report', date: '2026-11-20', time: '', modality: 'online', priceCents: 15_000, status: 'done', payment: null, source: 'panel' });
    await sync('session', 'inf');
    const page = p.calls.filter((c) => c.url.pathname.endsWith('/pages')).at(-1)!.body as { parent: { data_source_id: string }; properties: Record<string, unknown> };
    expect(page.parent.data_source_id).toBe(n.SESSIONS_DS);
    expect(page.properties).toMatchObject({ title: { title: [{ type: 'text', text: { content: 'Informe' } }] }, tFec: { date: { start: '2026-11-20' } }, tPre: { number: 150 } });
    expect(m.link('notion', 'session', 'inf')?.external_id).toBe(n.page(12));
  });

  it('then sends only the properties that changed, and nothing when none did', async () => {
    const { m, p, sync } = setup([
      { method: 'POST', path: /\/pages$/, reply: created(n.page(1)) },
      { method: 'PATCH', path: /\/pages\//, reply: reply({ object: 'page' }) },
    ]);
    await sync('patient', 'p1');
    await sync('patient', 'p1');
    expect(p.calls.map((c) => c.url.pathname.split('/').pop())).toEqual(['query', 'pages']);
    m.put('patient', { id: 'p1', number: 1, name: 'Lucía Fernández Ortega', status: 'active', dni: '11111111H', modality: 'online', priceCents: 6500, defaultPayment: null, since: '2025-03' });
    await sync('patient', 'p1');
    expect(p.calls[2].body).toEqual({ properties: { sPre: { number: 65 } } });
  });

  it('moves the page of a deleted record to the trash, also when Notion no longer has it', async () => {
    const { m, p, sync } = setup([{ method: 'PATCH', path: /\/pages\//, reply: reply(n.notionError(404, 'object_not_found', 'Could not find page'), 404) }]);
    await m.db.saveLink(OWNER, 'notion', { entity: 'session', entity_id: 's1', external_id: n.page(11), meta: {} });
    m.drop('session', 's1');
    await sync('session', 's1');
    expect(p.calls[0].body).toEqual({ in_trash: true });
    expect(m.link('notion', 'session', 's1')).toBeUndefined();
  });

  it('takes a deleted record\'s page she already put in the trash as done, instead of retrying it forever', async () => {
    const { m, p, sync } = setup([{ method: 'PATCH', path: /\/pages\//, reply: reply(n.notionError(400, 'validation_error', "Can't edit block that is archived."), 400) }]);
    await m.db.saveLink(OWNER, 'notion', { entity: 'session', entity_id: 's1', external_id: n.page(11), meta: {} });
    m.drop('session', 's1');
    await sync('session', 's1');
    expect(p.calls[0].body).toEqual({ in_trash: true });
    expect(m.link('notion', 'session', 's1')).toBeUndefined();
  });

  it('trashes an archived patient and brings the page back when she restores her', async () => {
    const { m, p, sync } = setup([{ method: 'PATCH', path: /\/pages\//, reply: reply({ object: 'page' }) }]);
    await m.db.saveLink(OWNER, 'notion', { entity: 'patient', entity_id: 'p1', external_id: n.page(1), meta: {} });
    m.put('patient', { id: 'p1', number: 1, name: 'Lucía Fernández Ortega', status: 'active', dni: '11111111H', modality: 'online', priceCents: 6000, defaultPayment: null, since: '2025-03', archived: true });
    await sync('patient', 'p1');
    expect(p.calls[0].body).toMatchObject({ in_trash: true });
    m.put('patient', { id: 'p1', number: 1, name: 'Lucía Fernández Ortega', status: 'active', dni: '11111111H', modality: 'online', priceCents: 6000, defaultPayment: null, since: '2025-03' });
    await sync('patient', 'p1');
    expect(p.calls[1].body).toEqual({ properties: {}, in_trash: false });
  });

  it('makes a new page when hers was deleted for good, and restores one she put in the trash', async () => {
    const gone = setup([
      { method: 'PATCH', path: /\/pages\//, reply: reply(n.notionError(404, 'object_not_found', 'x'), 404) },
      { method: 'POST', path: /\/pages$/, reply: created(n.page(2)) },
    ]);
    await gone.m.db.saveLink(OWNER, 'notion', { entity: 'patient', entity_id: 'p1', external_id: n.page(1), meta: {} });
    await gone.sync('patient', 'p1');
    expect(gone.m.link('notion', 'patient', 'p1')?.external_id).toBe(n.page(2));

    const trashed = setup([
      { method: 'PATCH', path: /\/pages\//, reply: reply(n.notionError(400, 'validation_error', "Can't edit block that is archived."), 400), times: 1 },
      { method: 'PATCH', path: /\/pages\//, reply: reply({ object: 'page' }) },
    ]);
    await trashed.m.db.saveLink(OWNER, 'notion', { entity: 'patient', entity_id: 'p1', external_id: n.page(1), meta: {} });
    await trashed.sync('patient', 'p1');
    expect(trashed.p.calls[1].body).toMatchObject({ in_trash: false });
  });

  it('never makes a second page when the answer to the first was lost', async () => {
    const made: { id: string; panelId: string }[] = [];
    const { m, p, sync } = setup([
      {
        method: 'POST',
        path: /\/query$/,
        reply: (call) => reply(n.queryResponse(made.filter((page) => page.panelId === (call.body as { filter: { rich_text: { equals: string } } }).filter.rich_text.equals).map(({ id }) => ({ object: 'page', id, properties: {} })) as never)),
      },
      {
        method: 'POST',
        path: /\/pages$/,
        reply: (call) => {
          // Notion creates the page; its answer never reaches the drain.
          made.push({ id: n.page(1), panelId: ((call.body as { properties: Record<string, { rich_text: { text: { content: string } }[] }> }).properties['ID del panel']?.rich_text[0].text.content) ?? '' });
          throw new TypeError('fetch failed');
        },
      },
      { method: 'PATCH', path: /\/pages\//, reply: reply({ object: 'page' }) },
    ]);
    await expect(sync('patient', 'p1')).rejects.toThrow('fetch failed');
    await sync('patient', 'p1');
    expect(p.calls.filter((c) => c.method === 'POST' && c.url.pathname.endsWith('/pages'))).toHaveLength(1);
    expect(m.link('notion', 'patient', 'p1')?.external_id).toBe(n.page(1));
  });

  it('keeps its pace under Notion\'s rate limit and surfaces a 429 with its Retry-After', async () => {
    const { p, ctx } = setup([
      { method: 'POST', path: /\/pages$/, reply: reply(n.notionError(429, 'rate_limited', 'slow down'), 429, { 'Retry-After': '12' }) },
    ]);
    await expect(ctx.api.createPage(n.PATIENTS_DS, {})).rejects.toMatchObject({ status: 429, code: 'rate_limited', retryAfter: 12 });
    await expect(ctx.api.createPage(n.PATIENTS_DS, {})).rejects.toMatchObject({ status: 429 });
    expect(p.calls).toHaveLength(2);
  });
});
