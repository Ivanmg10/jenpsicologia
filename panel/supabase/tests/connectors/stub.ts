// Stand-in Google and Notion for the end-to-end run: the endpoints the connectors call, answering in the documented
// shapes and keeping what was written, so the run can check what reached the "provider".

import { createServer, type Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import * as g from '../../functions/_shared/fixtures/google.ts';
import * as n from '../../functions/_shared/fixtures/notion.ts';

type Json = Record<string, any>;

export interface StubState {
  calls: { method: string; path: string }[];
  events: Map<string, Map<string, Json>>;
  pages: Map<string, Json & { dataSource: string }>;
  /** Her two data sources, whose columns the connector may add to. */
  sources: Map<string, Json>;
  /** Answer the next calendar calls with 503, as during an outage. */
  googleDown: number;
  /** Answer the next Notion API calls with 429 and Retry-After: 1. */
  notionLimited: number;
  /** Emails accepted by the stand-in Resend, once per Idempotency-Key as Resend keeps them. */
  emails: Json[];
  /** Answer the next email sends with 500. */
  resendDown: number;
}

const readBody = (req: import('node:http').IncomingMessage) =>
  new Promise<string>((resolve) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => resolve(data));
  });

/** A write's property values in the shape a read returns (rich text gets its plain_text). */
function asRead(properties: Json): Json {
  const out: Json = {};
  for (const [id, value] of Object.entries(properties)) {
    const [type, v] = Object.entries(value as Json)[0];
    out[id] = { id, type, [type]: type === 'title' || type === 'rich_text' ? (v as Json[]).map((t) => ({ ...t, plain_text: t.text.content })) : v };
  }
  return out;
}

export function startStub(port: number, host: string): Promise<{ server: Server; state: StubState; url: string }> {
  const state: StubState = {
    calls: [],
    events: new Map([['primary', new Map()], ['c_8a1b2c3d@group.calendar.google.com', new Map()]]),
    pages: new Map(),
    sources: new Map<string, Json>([[n.PATIENTS_DS, structuredClone(n.patientsSource)], [n.SESSIONS_DS, structuredClone(n.sessionsSource)]]),
    googleDown: 0,
    notionLimited: 0,
    emails: [],
    resendDown: 0,
  };
  const idempotent = new Map<string, { body: string; id: string }>();
  state.events.get('primary')!.set('handmade1', structuredClone(g.eventsList.items[0]));
  for (const p of n.patientPages) state.pages.set(p.id, { ...structuredClone(p), dataSource: n.PATIENTS_DS });
  for (const p of n.sessionPages) state.pages.set(p.id, { ...structuredClone(p), dataSource: n.SESSIONS_DS });

  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://stub');
    const path = url.pathname;
    state.calls.push({ method: req.method!, path });
    const text = await readBody(req);
    const body: Json = text ? (req.headers['content-type']?.includes('json') ? JSON.parse(text) : Object.fromEntries(new URLSearchParams(text))) : {};
    const send = (status: number, payload?: unknown) => {
      res.writeHead(status, payload === undefined ? {} : { 'Content-Type': 'application/json' });
      res.end(payload === undefined ? undefined : JSON.stringify(payload));
    };
    const redirect = (to: string) => {
      res.writeHead(302, { Location: to });
      res.end();
    };

    // Google -------------------------------------------------------------------------------------------------
    if (path === '/google/auth') {
      const back = new URL(url.searchParams.get('redirect_uri')!);
      back.search = new URLSearchParams({ code: 'g-code', state: url.searchParams.get('state')!, scope: url.searchParams.get('scope')! }).toString();
      return redirect(back.toString());
    }
    if (path === '/google/token') {
      if (body.grant_type === 'authorization_code' && body.code === 'g-code') return send(200, g.tokenResponse);
      if (body.grant_type === 'refresh_token' && body.refresh_token === g.tokenResponse.refresh_token) return send(200, g.refreshResponse);
      return send(400, g.invalidGrant);
    }
    if (path === '/google/revoke') return send(200, {});
    if (path.startsWith('/google/calendar/v3/')) {
      if (!req.headers.authorization?.startsWith('Bearer ya29.')) return send(401, g.authError);
      if (state.googleDown > 0 && !path.includes('calendarList')) {
        state.googleDown--;
        return send(503, { error: { code: 503, message: 'Backend Error', errors: [{ reason: 'backendError' }] } });
      }
      const rest = path.slice('/google/calendar/v3'.length);
      if (rest === '/users/me/calendarList') return send(200, g.calendarList);
      const entry = rest.match(/^\/users\/me\/calendarList\/(.+)$/);
      if (entry) {
        const id = decodeURIComponent(entry[1]);
        const found = id === 'primary' ? g.primaryEntry : g.calendarList.items.find((c) => c.id === id);
        return found ? send(200, found) : send(404, g.notFound);
      }
      const m = rest.match(/^\/calendars\/([^/]+)\/events(?:\/([^/]+))?(\/move)?$/);
      if (m) {
        const calendar = state.events.get(decodeURIComponent(m[1]));
        if (!calendar) return send(404, g.notFound);
        const id = m[2] && decodeURIComponent(m[2]);
        if (!id && req.method === 'POST') {
          if (calendar.has(body.id)) return send(409, g.duplicate);
          calendar.set(body.id, { ...body, kind: 'calendar#event', organizer: { email: g.primaryEntry.id, self: true } });
          return send(200, calendar.get(body.id));
        }
        if (!id && req.method === 'GET') {
          const min = Date.parse(url.searchParams.get('timeMin')!);
          const max = Date.parse(url.searchParams.get('timeMax')!);
          const items = [...calendar.values()].filter((e) => e.status !== 'cancelled' && e.start?.dateTime && Date.parse(e.start.dateTime + (/[+-]\d\d:\d\d$|Z$/.test(e.start.dateTime) ? '' : '+01:00')) < max && Date.parse(e.end.dateTime + (/[+-]\d\d:\d\d$|Z$/.test(e.end.dateTime) ? '' : '+01:00')) > min);
          return send(200, { kind: 'calendar#events', timeZone: 'Europe/Madrid', items });
        }
        const event = id ? calendar.get(id) : undefined;
        if (m[3] && req.method === 'POST') {
          if (!event) return send(404, g.notFound);
          calendar.delete(id!);
          state.events.get(url.searchParams.get('destination')!)!.set(id!, event);
          return send(200, event);
        }
        if (req.method === 'PATCH') {
          if (!event) return send(404, g.notFound);
          // Patch semantics: private properties merge, and one set to null is deleted.
          const marks = Object.entries({ ...event.extendedProperties?.private, ...body.extendedProperties?.private }).filter(([, v]) => v !== null);
          calendar.set(id!, { ...event, ...body, ...(body.extendedProperties && { extendedProperties: { ...event.extendedProperties, ...body.extendedProperties, private: Object.fromEntries(marks) } }) });
          return send(200, calendar.get(id!));
        }
        if (req.method === 'DELETE') {
          if (!event) return send(404, g.notFound);
          if (event.status === 'cancelled') return send(410, g.deleted);
          event.status = 'cancelled';
          return send(204);
        }
      }
    }

    // Resend (https://resend.com/docs/api-reference/emails/send-email) ------------------------------------------
    if (path === '/resend/emails' && req.method === 'POST') {
      if (req.headers.authorization !== 'Bearer re_stub_key') return send(401, { statusCode: 401, name: 'validation_error', message: 'API key is invalid' });
      if (state.resendDown > 0) {
        state.resendDown--;
        return send(500, { statusCode: 500, name: 'application_error', message: 'Internal server error' });
      }
      const key = req.headers['idempotency-key'] as string | undefined;
      const seen = key ? idempotent.get(key) : undefined;
      if (seen) return seen.body === text ? send(200, { id: seen.id }) : send(409, { statusCode: 409, name: 'invalid_idempotent_request', message: 'x' });
      const id = randomUUID();
      if (key) idempotent.set(key, { body: text, id });
      state.emails.push({ ...body, id, idempotencyKey: key });
      return send(200, { id });
    }

    // Notion -------------------------------------------------------------------------------------------------
    if (path === '/notion/v1/oauth/authorize') {
      const back = new URL(url.searchParams.get('redirect_uri')!);
      back.search = new URLSearchParams({ code: 'n-code', state: url.searchParams.get('state')! }).toString();
      return redirect(back.toString());
    }
    if (path.startsWith('/notion/v1/')) {
      if (req.headers['notion-version'] !== '2026-03-11') return send(400, n.notionError(400, 'missing_version', 'Notion-Version header failed validation'));
      const rest = path.slice('/notion/v1'.length);
      if (rest === '/oauth/token') return body.code === 'n-code' || body.grant_type === 'refresh_token' ? send(200, n.tokenResponse) : send(400, { error: 'invalid_grant' });
      if (rest === '/oauth/revoke') return send(200, { request_id: randomUUID() });
      if (req.headers.authorization !== `Bearer ${n.tokenResponse.access_token}`) return send(401, n.notionError(401, 'unauthorized', 'API token is invalid.'));
      if (state.notionLimited > 0) {
        state.notionLimited--;
        res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '1' });
        return res.end(JSON.stringify(n.notionError(429, 'rate_limited', 'You have been rate limited.')));
      }
      if (rest === '/search') return send(200, n.searchResponse);
      const source = rest.match(/^\/data_sources\/([^/]+)(\/query)?$/);
      if (source) {
        const schema = state.sources.get(source[1]);
        if (!schema) return send(404, n.notionError(404, 'object_not_found', 'Could not find data source.'));
        if (!source[2] && req.method === 'PATCH') {
          for (const [name, column] of Object.entries(body.properties ?? {}) as [string, Json][]) schema.properties[name] = { id: randomUUID().slice(0, 4), name, type: column.type, [column.type]: {} };
          return send(200, schema);
        }
        if (!source[2]) return send(200, schema);
        // A text filter by column name, as the connector looks a page up by the panel's id.
        const wanted = body.filter?.rich_text?.equals;
        const matches = (p: Json) => wanted === undefined || p.properties[body.filter.property]?.rich_text?.map((t: Json) => t.plain_text).join('') === wanted;
        const pages = [...state.pages.values()].filter((p) => p.dataSource === source[1] && !p.in_trash && matches(p)).map(({ dataSource: _, ...p }) => p);
        return send(200, n.queryResponse(pages));
      }
      if (rest === '/pages' && req.method === 'POST') {
        const id = randomUUID();
        state.pages.set(id, { object: 'page', id, url: `https://www.notion.so/${id.replace(/-/g, '')}`, in_trash: false, properties: asRead(body.properties), dataSource: body.parent.data_source_id });
        return send(200, { object: 'page', id });
      }
      const property = rest.match(/^\/pages\/([^/]+)\/properties\/([^/]+)$/);
      if (property && req.method === 'GET') {
        const value = Object.values((state.pages.get(property[1])?.properties ?? {}) as Json).find((p: Json) => p.id === decodeURIComponent(property[2]));
        if (!value) return send(404, n.notionError(404, 'object_not_found', 'Could not find page or property.'));
        return send(200, { object: 'property_item', ...value });
      }
      const page = rest.match(/^\/pages\/([^/]+)$/);
      if (page && req.method === 'PATCH') {
        const found = state.pages.get(page[1]);
        if (!found) return send(404, n.notionError(404, 'object_not_found', 'Could not find page.'));
        if (found.in_trash && body.in_trash !== false) return send(400, n.notionError(400, 'validation_error', "Can't edit block that is archived."));
        Object.assign(found.properties, asRead(body.properties ?? {}));
        if (typeof body.in_trash === 'boolean') found.in_trash = body.in_trash;
        return send(200, { object: 'page', id: found.id });
      }
    }
    send(404, { error: 'stub: no route ' + req.method + ' ' + path });
  });
  return new Promise((resolve) => server.listen(port, host, () => resolve({ server, state, url: `http://${host}:${port}` })));
}
