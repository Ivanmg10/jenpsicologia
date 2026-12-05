import { describe, expect, it } from 'vitest';
import * as g from '../fixtures/google.ts';
import { verifyState } from '../state.ts';
import { ENV, memoryDb, OWNER, post, providers, reply, testDeps } from '../testing.ts';
import { calendarDrain, calendarInboxHandler, googleCallback, googleConnect, googleDisconnect } from './handlers.ts';

const connected = async (m: ReturnType<typeof memoryDb>, over: Record<string, unknown> = {}) => {
  await m.db.saveToken({ owner: OWNER, provider: 'google', access_token: 'tok', refresh_token: 'refresh', expires_at: '2026-11-24T10:00:00Z', ...over });
  m.settings.set(OWNER, { hours: { sessionMinutes: 50 } });
};

async function connectUrl(m = memoryDb()) {
  const deps = testDeps({ db: m.db });
  const response = await googleConnect(post('google-connect'), deps);
  return { deps, response, url: new URL(((await response.json()) as { url: string }).url) };
}

describe('google-connect', () => {
  it('refuses a caller without her session', async () => {
    const response = await googleConnect(post('google-connect', undefined, {}), testDeps({ db: memoryDb().db }));
    expect(response.status).toBe(401);
  });

  it('answers the preflight for the panel origin only', async () => {
    const response = await googleConnect(new Request('https://ref.supabase.co/functions/v1/google-connect', { method: 'OPTIONS' }), testDeps({ db: memoryDb().db }));
    expect(response.headers.get('access-control-allow-origin')).toBe('https://panel.example.test');
  });

  it('asks for offline access to her own calendars, with a state bound to her', async () => {
    const { url, deps } = await connectUrl();
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'google-client',
      redirect_uri: 'https://ref.supabase.co/functions/v1/google-callback',
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/calendar.events.owned https://www.googleapis.com/auth/calendar.calendarlist.readonly',
      access_type: 'offline',
      prompt: 'consent',
    });
    expect(await verifyState(ENV.OAUTH_STATE_SECRET, url.searchParams.get('state')!, 'google', deps.now())).toMatchObject({ ok: true, user: OWNER });
  });
});

describe('google-callback', () => {
  const callback = async (query: Record<string, string>, routes: Parameters<typeof providers>[0] = []) => {
    const m = memoryDb();
    const { url } = await connectUrl(m);
    const p = providers(routes);
    const params = new URLSearchParams({ state: url.searchParams.get('state')!, ...query });
    const response = await googleCallback(new Request(`https://ref.supabase.co/functions/v1/google-callback?${params}`), testDeps({ db: m.db, fetch: p.fetch }));
    return { m, p, response, location: response.headers.get('location') };
  };

  it('stores her tokens and address server-side, wakes the drain and returns her to Calendario', async () => {
    const { m, p, response, location } = await callback({ code: '4/0Ab-test' }, [
      { method: 'POST', path: /\/token$/, reply: reply(g.tokenResponse) },
      { method: 'GET', path: /\/users\/me\/calendarList\/primary$/, reply: reply(g.primaryEntry) },
    ]);
    expect(response.status).toBe(303);
    expect(location).toBe('https://panel.example.test/panel/ajustes/conexiones/calendario?google=conectado');
    expect(p.calls[0].body).toEqual({ code: '4/0Ab-test', client_id: 'google-client', client_secret: 'google-secret', redirect_uri: 'https://ref.supabase.co/functions/v1/google-callback', grant_type: 'authorization_code' });
    expect(m.tokens.get(`${OWNER}/google`)).toMatchObject({ access_token: g.tokenResponse.access_token, refresh_token: g.tokenResponse.refresh_token, account: 'consulta.eden@example.test', broken_at: null });
    expect(m.woke).toEqual(['google']);
  });

  it('takes a state once: a replayed return is refused and exchanges nothing', async () => {
    const m = memoryDb();
    const { url } = await connectUrl(m);
    const p = providers([
      { method: 'POST', path: /\/token$/, reply: reply(g.tokenResponse) },
      { method: 'GET', path: /\/users\/me\/calendarList\/primary$/, reply: reply(g.primaryEntry) },
    ]);
    const back = async () => (await googleCallback(new Request(`https://ref.supabase.co/functions/v1/google-callback?${new URLSearchParams({ state: url.searchParams.get('state')!, code: 'c' })}`), testDeps({ db: m.db, fetch: p.fetch }))).headers.get('location');
    expect(await back()).toMatch(/google=conectado$/);
    m.tokens.clear();
    expect(await back()).toMatch(/google=caducado$/);
    expect(p.calls.filter((c) => c.url.pathname.endsWith('/token'))).toHaveLength(1);
    expect(m.tokens.size).toBe(0);
  });

  it('says cancelado when she declines, and stores nothing', async () => {
    const { m, location } = await callback({ error: 'access_denied' });
    expect(location).toMatch(/google=cancelado$/);
    expect(m.tokens.size).toBe(0);
  });

  it('says permisos and revokes when she unticked the calendar permission', async () => {
    const { m, p, location } = await callback({ code: 'c' }, [
      { method: 'POST', path: /\/token$/, reply: reply({ ...g.tokenResponse, scope: 'https://www.googleapis.com/auth/calendar.calendarlist.readonly' }) },
      { method: 'POST', path: /\/revoke$/, reply: reply({}) },
    ]);
    expect(location).toMatch(/google=permisos$/);
    expect(p.calls[1].body).toEqual({ token: g.tokenResponse.refresh_token });
    expect(m.tokens.size).toBe(0);
  });

  it('refuses a forged state', async () => {
    const m = memoryDb();
    const response = await googleCallback(new Request('https://ref.supabase.co/functions/v1/google-callback?code=c&state=forged.sig'), testDeps({ db: m.db }));
    expect(response.headers.get('location')).toMatch(/google=error$/);
    expect(m.tokens.size).toBe(0);
  });
});

describe('calendar-inbox', () => {
  it('offers only her own timed events in the window that no session owns, flagging those she hid', async () => {
    const m = memoryDb();
    await connected(m);
    await m.db.saveLink(OWNER, 'google', { entity: 'session', entity_id: 's-9', external_id: 'linked', meta: {} });
    m.hidden.push('handmade2');
    const p = providers([{ method: 'GET', path: /\/calendars\/primary\/events$/, reply: reply(g.eventsList) }]);
    const response = await calendarInboxHandler(post('calendar-inbox', { from: '2026-11-01', to: '2026-12-01' }), testDeps({ db: m.db, fetch: p.fetch }));
    expect(await response.json()).toEqual([
      { id: 'handmade1', date: '2026-11-23', time: '10:00', minutes: 60, title: 'Lucía Fernández' },
      { id: 'handmade2', date: '2026-11-24', time: '17:00', minutes: 50, title: 'Pablo', hidden: true },
    ]);
    expect(p.calls[0].url.searchParams.get('singleEvents')).toBe('true');
  });

  it('leaves out an event a session owns even when she had also hidden it', async () => {
    const m = memoryDb();
    await connected(m);
    await m.db.saveLink(OWNER, 'google', { entity: 'session', entity_id: 's-9', external_id: 'handmade2', meta: {} });
    m.hidden.push('handmade2');
    const p = providers([{ method: 'GET', path: /\/events$/, reply: reply(g.eventsList) }]);
    const response = await calendarInboxHandler(post('calendar-inbox', { from: '2026-11-01', to: '2026-12-01' }), testDeps({ db: m.db, fetch: p.fetch }));
    expect(((await response.json()) as { id: string }[]).map((e) => e.id)).toEqual(['handmade1', 'linked']);
  });

  it('refuses a window that is not two dates in order', async () => {
    const m = memoryDb();
    await connected(m);
    const response = await calendarInboxHandler(post('calendar-inbox', { from: '2026-12-01', to: '2026-11-01' }), testDeps({ db: m.db }));
    expect(response.status).toBe(400);
  });

  it('renews an expired token first, and asks her to reconnect when Google refuses the grant', async () => {
    const m = memoryDb();
    await connected(m, { expires_at: '2026-11-24T08:00:00Z' });
    const p = providers([
      { method: 'POST', path: /\/token$/, reply: reply(g.refreshResponse), times: 1 },
      { method: 'GET', path: /\/events$/, reply: reply({ ...g.eventsList, items: [] }) },
    ]);
    const deps = testDeps({ db: m.db, fetch: p.fetch });
    expect((await calendarInboxHandler(post('calendar-inbox', { from: '2026-11-01', to: '2026-11-30' }), deps)).status).toBe(200);
    expect(p.calls[0].body).toMatchObject({ grant_type: 'refresh_token', refresh_token: 'refresh' });
    expect(m.tokens.get(`${OWNER}/google`)?.access_token).toBe(g.refreshResponse.access_token);

    const m2 = memoryDb();
    await connected(m2, { expires_at: '2026-11-24T08:00:00Z' });
    const refused = providers([{ method: 'POST', path: /\/token$/, reply: reply(g.invalidGrant, 400) }]);
    const response = await calendarInboxHandler(post('calendar-inbox', { from: '2026-11-01', to: '2026-11-30' }), testDeps({ db: m2.db, fetch: refused.fetch }));
    expect([response.status, await response.json()]).toEqual([409, { error: 'reconnect' }]);
    expect(m2.tokens.get(`${OWNER}/google`)?.broken_at).not.toBeNull();
  });
});

describe('calendar-drain and google-disconnect', () => {
  it('answers only the database, at once, and drains in the background', async () => {
    const m = memoryDb();
    await connected(m);
    const deps = testDeps({ db: m.db });
    expect((await calendarDrain(post('calendar-drain', {}, {}), deps)).status).toBe(401);
    expect((await calendarDrain(post('calendar-drain', {}, { apikey: 'sb_publishable_x' }), deps)).status).toBe(401);
    const response = await calendarDrain(post('calendar-drain', {}, { apikey: 'sb_secret_test' }), deps);
    expect(response.status).toBe(202);
    await Promise.all(deps.pending);
  });

  it('revokes the grant and forgets the connection, even if Google is down', async () => {
    const m = memoryDb();
    await connected(m);
    const p = providers([{ method: 'POST', path: /\/revoke$/, reply: reply(g.backendError, 500) }]);
    const response = await googleDisconnect(post('google-disconnect'), testDeps({ db: m.db, fetch: p.fetch }));
    expect(await response.json()).toEqual({ ok: true });
    expect(p.calls[0].body).toEqual({ token: 'refresh' });
    expect(m.forgotten).toEqual(['google']);
  });
});
