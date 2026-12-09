// End to end on a local Supabase stack: serves the connector functions against stub Google and Notion servers, drives
// every flow through the real database (triggers, pg_net, pg_cron's tick, RLS) and checks what reached the providers.
//
//   node supabase/tests/connectors/e2e.ts [--workdir <dir holding supabase/>]
//
// Needs a running local stack (npx supabase@3.1.0 start) with the migrations applied, and Docker. It serves the
// functions itself, creates a throwaway user and removes it, its Vault secrets and the served functions at the end.

import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import * as n from '../../functions/_shared/fixtures/notion.ts';
import { startStub } from './stub.ts';

const workdir = resolve(process.argv[process.argv.indexOf('--workdir') + 1] && process.argv.includes('--workdir') ? process.argv[process.argv.indexOf('--workdir') + 1] : '.');
const cli = ['-y', 'supabase@3.1.0'];
const projectId = readFileSync(join(workdir, 'supabase/config.toml'), 'utf8').match(/^project_id = "(.+)"$/m)![1];
const status = JSON.parse(spawnSync('npx', [...cli, 'status', '-o', 'json', '--workdir', workdir], { encoding: 'utf8' }).stdout.match(/\{[\s\S]*\}/)![0]);
const API: string = status.API_URL;
const SECRET: string = status.SECRET_KEY;
const PUBLISHABLE: string = status.PUBLISHABLE_KEY;
const FUNCTIONS = `${API}/functions/v1`;
const PANEL = 'http://127.0.0.1:5173/panel';

let failed = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failed++;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(read: () => Promise<T>, done: (value: T) => boolean, label: string, ms = 30_000): Promise<T> {
  const end = Date.now() + ms;
  let value = await read();
  while (!done(value) && Date.now() < end) {
    await sleep(300);
    value = await read();
  }
  check(done(value), label);
  return value;
}
function sql(text: string): string {
  const r = spawnSync('docker', ['exec', '-i', `supabase_db_${projectId}`, 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1'], { input: text, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}

// Stub providers on the Docker network's gateway: reachable from the functions' container and from this host.
const gateway = spawnSync('docker', ['network', 'inspect', `supabase_network_${projectId}`, '-f', '{{(index .IPAM.Config 0).Gateway}}'], { encoding: 'utf8' }).stdout.trim();
const stub = await startStub(0, gateway).then(async (s) => s);
const stubUrl = `http://${gateway}:${(stub.server.address() as { port: number }).port}`;

const dir = mkdtempSync(join(tmpdir(), 'eden-connectors-e2e-'));
const envFile = join(dir, 'functions.env');
writeFileSync(envFile, [
  `PANEL_URL=${PANEL}`,
  `OAUTH_STATE_SECRET=${randomBytes(36).toString('base64url')}`,
  'GOOGLE_CLIENT_ID=stub-google-client',
  'GOOGLE_CLIENT_SECRET=stub-google-secret',
  'NOTION_CLIENT_ID=stub-notion-client',
  'NOTION_CLIENT_SECRET=stub-notion-secret',
  `CONNECTORS_PUBLIC_URL=${FUNCTIONS}`,
  `CONNECTORS_PROVIDER_URL=${stubUrl}`,
].join('\n'));
const serve = spawn('npx', [...cli, 'functions', 'serve', '--env-file', envFile, '--workdir', workdir], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let serveLog = '';
serve.stdout.on('data', (d) => (serveLog += d));
serve.stderr.on('data', (d) => (serveLog += d));

const admin = { apikey: SECRET, Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' };
const email = `e2e-${randomBytes(4).toString('hex')}@example.test`;
const password = randomBytes(18).toString('base64url');
let userId = '';

try {
  // Ready when the functions answer a preflight.
  const ready = await until(() => fetch(`${FUNCTIONS}/google-connect`, { method: 'OPTIONS' }).then((r) => r.status, () => 0), (s) => s === 200, 'functions are served', 90_000);
  if (ready !== 200) throw new Error(serveLog.slice(-2000));
  sql(`select vault.create_secret('http://kong:8000/functions/v1', 'eden_functions_url'); select vault.create_secret('${SECRET}', 'eden_drain_key');`);

  userId = (await (await fetch(`${API}/auth/v1/admin/users`, { method: 'POST', headers: admin, body: JSON.stringify({ email, password, email_confirm: true }) })).json()).id;
  const session = await (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: PUBLISHABLE, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })).json();
  const her = { apikey: PUBLISHABLE, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' };
  const call = async (name: string, body: unknown = {}) => fetch(`${FUNCTIONS}/${name}`, { method: 'POST', headers: her, body: JSON.stringify(body) });
  const rest = async (path: string, init: RequestInit = {}) => fetch(`${API}/rest/v1/${path}`, { ...init, headers: { ...her, Prefer: 'return=representation', ...(init.headers ?? {}) } });
  const rows = async (path: string) => (await rest(path)).json();
  const statusOf = async (provider: string) => ((await (await rest('rpc/connector_status', { method: 'POST', body: '{}' })).json()) as { provider: string }[]).find((s) => s.provider === provider) as Record<string, any> | undefined;
  let lastCallback = '';
  const connect = async (provider: 'google' | 'notion') => {
    const { url } = await (await call(`${provider}-connect`)).json();
    const toCallback = await fetch(url, { redirect: 'manual' });
    lastCallback = toCallback.headers.get('location')!;
    const back = await fetch(lastCallback, { redirect: 'manual' });
    return back.headers.get('location');
  };
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const own = (calendar: string, sessionId: string) => [...stub.state.events.get(calendar)!.values()].find((e) => e.extendedProperties?.private?.edenSession === sessionId);

  const settings = { hours: { sessionMinutes: 50 }, prices: { online: 5500, inPerson: 4500 }, googleCalendar: { calendar: '', eventTitle: 'initials', createOnSave: true } };
  await rest('settings', { method: 'POST', body: JSON.stringify({ owner: userId, data: settings }) });
  await rest('patients', { method: 'POST', body: JSON.stringify({ id: 'e2e-lucia', owner: userId, data: { id: 'e2e-lucia', number: 1, name: 'Lucía Fernández Ortega', status: 'active', dni: null, modality: 'online', priceCents: 6000, defaultPayment: null, since: null } }) });

  // Google Calendar ----------------------------------------------------------------------------------------------
  check((await connect('google')) === `${PANEL}/ajustes/conexiones/calendario?google=conectado`, 'Google consent returns her to Calendario, connected');
  check((await statusOf('google'))?.account === 'consulta.eden@example.test', 'the status shows her Google address');
  const replayed = (await fetch(lastCallback, { redirect: 'manual' })).headers.get('location');
  check(replayed === `${PANEL}/ajustes/conexiones/calendario?google=caducado`, 'the same consent link coming back again connects nothing');
  check((await rest('connector_tokens')).status >= 400, 'the panel cannot read the tokens');

  const s1 = { id: 'e2e-s1', patientId: 'e2e-lucia', date: tomorrow, time: '10:00', modality: 'online', priceCents: 6000, status: 'upcoming', payment: null, source: 'panel' };
  await rest('sessions', { method: 'POST', body: JSON.stringify({ id: s1.id, owner: userId, patient_id: s1.patientId, date: s1.date, data: s1 }) });
  const created = await until(async () => own('primary', 'e2e-s1'), Boolean, 'saving a session creates its event (trigger, pg_net, calendar-drain)');
  check(created?.summary === 'Sesión · L. F. O.' && created?.start?.dateTime === `${tomorrow}T10:00:00`, 'the event shows her initials and the session time');
  check((await rows('external_links?provider=eq.google'))[0]?.entity_id === 'e2e-s1', 'the event is linked to the session');

  const move = async (time: string) => rest(`sessions?id=eq.e2e-s1`, { method: 'PATCH', body: JSON.stringify({ data: { ...s1, time } }) });
  await move('11:00');
  await until(async () => own('primary', 'e2e-s1')?.start?.dateTime, (t) => t === `${tomorrow}T11:00:00`, 'moving the session moves the event');

  stub.state.googleDown = 3;
  await move('12:00');
  const waiting = await until(async () => (await rows('sync_queue?provider=eq.google&done_at=is.null'))[0], (r: any) => r?.attempts === 1, 'during an outage the change waits with one attempt counted');
  check(Date.parse(waiting?.next_at) > Date.now(), 'and its next try is after the backoff');
  check((await statusOf('google'))?.failing === 1, 'the status shows it failing');
  stub.state.googleDown = 0;
  sql(`update public.sync_queue set next_at = now() where owner = '${userId}' and done_at is null; select public.connectors_tick();`);
  await until(async () => own('primary', 'e2e-s1')?.start?.dateTime, (t) => t === `${tomorrow}T12:00:00`, "the minute cron's tick retries it once the provider is back");

  const inbox = await (await call('calendar-inbox', { from: '2026-11-01', to: '2027-01-31' })).json();
  check(Array.isArray(inbox) && inbox.some((e: any) => e.id === 'handmade1' && e.time === '10:00') && !inbox.some((e: any) => e.id === created?.id), 'the inbox offers her own event and not the panel\'s');
  // "No es sesión" keeps the event listed, flagged, so "Ver ocultos" can bring it back; "Mostrar" clears the flag.
  check((await rest('calendar_hidden', { method: 'POST', body: JSON.stringify({ event_id: 'handmade1' }) })).ok, 'she hides her event (calendar_hidden, as the panel writes it)');
  const withHidden = await (await call('calendar-inbox', { from: '2026-11-01', to: '2027-01-31' })).json();
  check(withHidden.some((e: any) => e.id === 'handmade1' && e.hidden === true) && withHidden.filter((e: any) => e.hidden).length === 1, 'the inbox still lists the hidden event, flagged hidden');
  check((await rest('calendar_hidden?event_id=eq.handmade1', { method: 'DELETE' })).ok, '"Mostrar" removes the hide');
  const shownAgain = await (await call('calendar-inbox', { from: '2026-11-01', to: '2027-01-31' })).json();
  check(shownAgain.some((e: any) => e.id === 'handmade1' && !('hidden' in e)), 'and the inbox lists it unflagged again');
  await rest('calendar_hidden', { method: 'POST', body: JSON.stringify({ event_id: 'handmade1' }) });
  const s2 = { id: 'e2e-s2', patientId: 'e2e-lucia', date: '2026-11-23', time: '10:00', modality: 'online', priceCents: 6000, status: 'done', payment: null, source: 'googleCalendar', gcalEventId: 'handmade1' };
  await rest('sessions', { method: 'POST', body: JSON.stringify({ id: s2.id, owner: userId, patient_id: s2.patientId, date: s2.date, data: s2 }) });
  await until(async () => stub.state.events.get('primary')!.get('handmade1'), (e) => e?.extendedProperties?.private?.edenSession === 'e2e-s2' && e.summary === 'Lucía Fernández', 'Registrar links her event to the new session, keeping her title');
  const afterInbox = await (await call('calendar-inbox', { from: '2026-11-01', to: '2027-01-31' })).json();
  check(!afterInbox.some((e: any) => e.id === 'handmade1'), 'and the inbox stops offering it, even though she had hidden it');

  // As the panel saves settings: through save_settings, its only way to write them.
  const saveSettings = (patch: unknown) => rest('rpc/save_settings', { method: 'POST', body: JSON.stringify({ patch }) });
  await saveSettings({ googleCalendar: { ...settings.googleCalendar, calendar: 'c_8a1b2c3d@group.calendar.google.com' } });
  await until(async () => own('c_8a1b2c3d@group.calendar.google.com', 'e2e-s1'), Boolean, 'choosing another calendar moves the events there');

  // Archiving her takes her coming sessions out of the calendar and keeps the past ones; restoring her brings the same
  // events back, also with "Crear el evento al guardar" off.
  const other = 'c_8a1b2c3d@group.calendar.google.com';
  const queueEmpty = (label: string) => until(async () => (await rows(`sync_queue?provider=eq.google&done_at=is.null`)).length, (n) => n === 0, label);
  const lucia = (await rows('patients?id=eq.e2e-lucia'))[0];
  await rest('patients?id=eq.e2e-lucia', { method: 'PATCH', body: JSON.stringify({ data: { ...lucia.data, archived: true } }) });
  await until(async () => own(other, 'e2e-s1')?.status, (s) => s === 'cancelled', 'archiving the patient removes the event of her coming session');
  await queueEmpty('and nothing else is left to sync');
  check(own('primary', 'e2e-s2')?.status === 'confirmed', 'her own event, of her past session, stays where she made it');
  await saveSettings({ googleCalendar: { ...settings.googleCalendar, calendar: other, createOnSave: false } });
  await rest('patients?id=eq.e2e-lucia', { method: 'PATCH', body: JSON.stringify({ data: { ...lucia.data, archived: false } }) });
  await until(async () => own(other, 'e2e-s1')?.status, (s) => s === 'confirmed', 'restoring her brings that event back');

  await rest('sessions?id=eq.e2e-s1', { method: 'DELETE' });
  await until(async () => own('c_8a1b2c3d@group.calendar.google.com', 'e2e-s1')?.status, (s) => s === 'cancelled', 'deleting the session deletes its event');

  // Notion ---------------------------------------------------------------------------------------------------------
  check((await connect('notion')) === `${PANEL}/ajustes/conexiones/notion?notion=conectado`, 'Notion consent returns her to Notion, connected');
  const sources = await (await call('notion-databases')).json();
  check(sources.map((s: any) => s.title).join() === 'Pacientes,Sesiones Mensuales', 'notion-databases lists what she shared');
  const result = await (await call('notion-import', { mapping: n.mapping })).json();
  check(result.review?.some((r: any) => r.reason === 'unknownPayment' && r.payment === 'Tarjeta'), 'a row paid with a method her mapping lacks names it, to add in Cobros');
  check(result.patients === 2 && result.sessions === 4 && result.duplicates === 1 && result.review.length === 6, `the import brings 2 patients and 4 sessions, links the one she had, 6 to review (${JSON.stringify({ ...result, review: result.review?.length })})`);
  check((await rows('sessions?select=source:data->>source')).filter((r: any) => r.source === 'notion').length === 4, 'the imported sessions are in the panel, with source notion');
  check((await rows(`sync_queue?entity_id=like.*-n-*`)).length === 0, 'imported records queue nothing back, to Notion or to Google');
  const pushed = await until(
    async () => [...stub.state.pages.values()].find((p) => p.dataSource === n.SESSIONS_DS && p.properties.tPac?.relation?.[0]?.id === n.page(1) && p.properties.title?.title?.[0]?.plain_text === 'Cita online' && p.properties.tFec?.date?.start === '2026-11-23T10:00:00'),
    Boolean,
    'a panel session Notion lacked is written there, with her wording and the patient relation',
  );
  const pablo = (await rows(`patients?id=eq.p-n-${n.page(2).replace(/-/g, '')}`))[0];
  await rest(`patients?id=eq.${pablo.id}`, { method: 'PATCH', body: JSON.stringify({ data: { ...pablo.data, priceCents: 5500 } }) });
  check(pushed?.properties['ID del panel']?.rich_text?.[0]?.plain_text === 'e2e-s2', 'the page it made carries the panel\'s id, which a retry looks up');
  check(Object.values(stub.state.sources.get(n.SESSIONS_DS)!.properties).some((c: any) => c.name === 'ID del panel' && c.type === 'rich_text'), 'in a text column the drain added to her database');
  await until(async () => stub.state.pages.get(n.page(2))?.properties.sPre?.number, (v) => v === 55, 'Panel → Notion: a changed price reaches his page');
  const s2Row = (await rows('sessions?id=eq.e2e-s2'))[0];
  await rest('sessions?id=eq.e2e-s2', { method: 'PATCH', body: JSON.stringify({ data: { ...s2Row.data, payment: 'card' } }) });
  await until(async () => stub.state.pages.get(pushed?.id)?.properties.tPag?.select?.name, (v) => v === 'Tarjeta', "a payment her Pagado has no option for is written with her method's name");
  const again = await (await call('notion-import', { mapping: n.mapping })).json();
  check(again.patients === 0 && again.sessions === 0, 'importing again doubles nothing');

  // scripts/backfill-since.mjs: patients an older import gave only the month of their Primera sesión get its day.
  // Set up as that import left them, written as the connectors write (no write-back to Notion): Marta with her month,
  // Lucía with a month before her Notion day (which must never move her later). Pablo's page has no day.
  const marta = `p-n-${n.page(3).replace(/-/g, '')}`;
  const sinceOf = (id: string) => sql(`select data ->> 'since' from public.patients where owner = '${userId}' and id = '${id}';`);
  sql(`begin; select set_config('eden.connector_write', 'on', true);
    update public.patients set data = jsonb_set(data, '{since}', '"2026-01"') where owner = '${userId}' and id = '${marta}';
    update public.patients set data = jsonb_set(data, '{since}', '"2025-02"') where owner = '${userId}' and id = 'e2e-lucia'; commit;`);
  const backfillEnv = join(dir, 'admin.env');
  writeFileSync(backfillEnv, [`SUPABASE_URL=${API}`, `SUPABASE_SECRET_KEY=${SECRET}`, `CONNECTORS_PROVIDER_URL=${stubUrl}`, 'NOTION_CLIENT_ID=stub-notion-client', 'NOTION_CLIENT_SECRET=stub-notion-secret'].join('\n'));
  // Asynchronous: the stub answering its Notion calls runs in this process.
  const backfill = (...args: string[]) =>
    new Promise<{ code: number | null; out: string }>((done) => {
      const run = spawn(process.execPath, ['--env-file', backfillEnv, join(workdir, 'scripts/backfill-since.mjs'), email, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      run.stdout.on('data', (d) => (out += d));
      run.stderr.on('data', (d) => (out += d));
      run.on('exit', (code) => done({ code, out }));
    });
  const callsBefore = stub.state.calls.length;
  const dry = await backfill();
  check(dry.code === 0 && dry.out.includes('Pacientes: 3; con página en Notion: 3; con día en Notion: 2') && dry.out.includes('Cambiarían: 1'), `the backfill counts one patient to change (${dry.out.trim().split('\n').slice(1).join(' | ')})`);
  check(dry.out.includes('sin día en Notion 1') && dry.out.includes('día de Notion en un mes posterior 1'), 'and says why the others stay: no day in Notion, a later month');
  check(sinceOf(marta) === '2026-01', 'without --yes it changes nothing');
  const read = stub.state.calls.slice(callsBefore).filter((c) => c.path.startsWith('/notion/v1/'));
  check(read.length === 3 && read.every((c) => c.method === 'GET' && c.path.endsWith('/properties/sFec')), 'it reads only the Primera sesión property of each linked page');
  // Notion asks it to slow down once: it waits Retry-After and goes on.
  stub.state.notionLimited = 1;
  const queuedBefore = sql(`select count(*) from public.sync_queue where owner = '${userId}';`);
  const applied = await backfill('--yes');
  check(applied.code === 0 && applied.out.includes('Cambiados: 1'), 'with --yes it saves the day, after waiting out a 429');
  check(sql(`select count(*) from public.sync_queue where owner = '${userId}';`) === queuedBefore, 'and queues nothing back to Notion, where the day came from');
  check(sinceOf(marta) === '2026-01-10' && sinceOf('e2e-lucia') === '2025-02', "Marta gets her Notion day; Lucía keeps her earlier month");
  const printed = dry.out + applied.out;
  check(!/\d{4}-\d{2}/.test(printed) && !/Marta|Lucía|Pablo|e2e-|p-n-/.test(printed) && !printed.includes(userId) && !printed.includes(email), 'it prints counts only: no name, id, date or email');
  check((await backfill()).out.includes('Cambiarían: 0'), 'run again, it has nothing left to change');
  stub.state.notionLimited = 2;
  const limited = await backfill();
  check(limited.code === 1 && limited.out.includes('Notion ha limitado las peticiones: parado tras leer 0 de 3 páginas'), `two 429s in a row stop it, with counts only (${limited.out.trim().split('\n').at(-1)})`);
  await rest('sessions?id=eq.e2e-s2', { method: 'DELETE' });
  await until(async () => stub.state.pages.get(pushed?.id)?.in_trash, (t) => t === true, 'deleting a session trashes its Notion page');
  const handmade = await until(async () => stub.state.events.get('primary')!.get('handmade1'), (e) => !e?.extendedProperties?.private?.edenSession, 'and leaves her own Google event in place, only unmarked');
  check(handmade?.status === 'confirmed' && handmade.summary === 'Lucía Fernández', 'with her title, as she made it');
  check((await rows('external_links?provider=eq.google&entity_id=eq.e2e-s2')).length === 0, 'and without its link');

  // Disconnect -------------------------------------------------------------------------------------------------------
  check((await (await call('google-disconnect')).json()).ok === true && (await (await call('notion-disconnect')).json()).ok === true, 'both disconnect');
  check(stub.state.calls.some((c) => c.path === '/google/revoke') && stub.state.calls.some((c) => c.path === '/notion/v1/oauth/revoke'), 'each grant is revoked at its provider');
  check((await (await rest('rpc/connector_status', { method: 'POST', body: '{}' })).json()).length === 0, 'and nothing of either connection is left');
} catch (error) {
  failed++;
  console.log('FAIL  run stopped:', error instanceof Error ? error.message : error);
} finally {
  try {
    if (userId) {
      // The core tables keep an account that still has rows (no cascade): the run's own rows go first, then the user.
      sql(`delete from public.sessions where owner = '${userId}'; delete from public.patients where owner = '${userId}'; delete from public.settings where owner = '${userId}';`);
      check((await fetch(`${API}/auth/v1/admin/users/${userId}`, { method: 'DELETE', headers: admin })).ok, 'the throwaway user is removed');
    }
    sql(`delete from vault.secrets where name in ('eden_functions_url', 'eden_drain_key');`);
  } catch (error) {
    failed++;
    console.log('FAIL  cleanup:', error instanceof Error ? error.message : error);
  }
  try {
    process.kill(-serve.pid!, 'SIGINT');
  } catch {
    // Already stopped.
  }
  await new Promise((r) => serve.once('exit', r).once('error', r));
  stub.server.close();
  // The functions log failures as "[name] code" only (no request data), so these lines are safe to print.
  if (failed) console.log(serveLog.split('\n').filter((line) => /\[[a-z-]+\]/.test(line)).slice(-20).join('\n'));
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
}
