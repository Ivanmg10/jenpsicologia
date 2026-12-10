// End to end on a local Supabase stack: automatic email reminders. Serves reminder-drain against a stand-in Resend
// (supabase/tests/connectors/stub.ts), wakes it the way pg_cron does (reminders_wake) and checks what reached the
// "provider" and the sessions, through the real database. Invented patients only.
//
//   node supabase/tests/reminders/e2e.ts [--workdir <dir holding supabase/>]
//
// Needs a running local stack (npx supabase@3.1.0 start) with the migrations applied, and Docker. It serves the
// functions itself (stop any other functions serve on the stack first), creates two throwaway users and removes them,
// their rows, the Vault secrets and the served functions at the end.

import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { startStub } from '../connectors/stub.ts';

const workdir = resolve(process.argv.includes('--workdir') ? process.argv[process.argv.indexOf('--workdir') + 1] : '.');
const cli = ['-y', 'supabase@3.1.0'];
const projectId = readFileSync(join(workdir, 'supabase/config.toml'), 'utf8').match(/^project_id = "(.+)"$/m)![1];
const status = JSON.parse(spawnSync('npx', [...cli, 'status', '-o', 'json', '--workdir', workdir], { encoding: 'utf8' }).stdout.match(/\{[\s\S]*\}/)![0]);
const API: string = status.API_URL;
const SECRET: string = status.SECRET_KEY;
const FUNCTIONS = `${API}/functions/v1`;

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

/** Date and HH:MM in Murcia, `hours` from now: how the panel stores a session's day and time. */
function madrid(hours: number): { date: string; time: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(Date.now() + hours * 3_600_000))
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

const gateway = spawnSync('docker', ['network', 'inspect', `supabase_network_${projectId}`, '-f', '{{(index .IPAM.Config 0).Gateway}}'], { encoding: 'utf8' }).stdout.trim();
const stub = await startStub(0, gateway);
const stubUrl = `http://${gateway}:${(stub.server.address() as { port: number }).port}`;

const dir = mkdtempSync(join(tmpdir(), 'eden-reminders-e2e-'));
const envFile = join(dir, 'functions.env');
writeFileSync(
  envFile,
  ['PANEL_URL=http://127.0.0.1:5173/panel', `OAUTH_STATE_SECRET=${randomBytes(36).toString('base64url')}`, 'RESEND_API_KEY=re_stub_key', 'REMINDER_FROM=Consulta <citas@example.test>', `CONNECTORS_PROVIDER_URL=${stubUrl}`].join('\n'),
  { mode: 0o600 },
);
const serve = spawn('npx', [...cli, 'functions', 'serve', '--env-file', envFile, '--workdir', workdir], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let serveLog = '';
serve.stdout.on('data', (d) => (serveLog += d));
serve.stderr.on('data', (d) => (serveLog += d));

const admin = { apikey: SECRET, Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' };
const users: string[] = [];
const insert = async (table: string, row: unknown) => {
  const res = await fetch(`${API}/rest/v1/${table}`, { method: 'POST', headers: admin, body: JSON.stringify(row) });
  if (!res.ok) throw new Error(`insert into ${table}: ${res.status}`);
};
const drain = async () => (await fetch(`${FUNCTIONS}/reminder-drain`, { method: 'POST', headers: { apikey: SECRET, 'Content-Type': 'application/json' }, body: '{}' })).json();
const reminded = (owner: string, id: string) => sql(`select coalesce(data ->> 'remindedAt', '') || '|' || coalesce(data ->> 'reminderChannel', '') from public.sessions where owner = '${owner}' and id = '${id}';`);

try {
  const ready = await until(() => fetch(`${FUNCTIONS}/reminder-drain`, { method: 'POST' }).then((r) => r.status, () => 0), (s) => s === 401, 'reminder-drain is served and refuses a call without the secret key', 90_000);
  if (ready !== 401) throw new Error(serveLog.slice(-2000));
  sql(`select vault.create_secret('http://kong:8000/functions/v1', 'eden_functions_url'); select vault.create_secret('${SECRET}', 'eden_drain_key');`);

  for (const _ of [0, 1]) {
    const email = `recordatorio-${randomBytes(4).toString('hex')}@example.test`;
    const created = await (await fetch(`${API}/auth/v1/admin/users`, { method: 'POST', headers: admin, body: JSON.stringify({ email, password: randomBytes(18).toString('base64url'), email_confirm: true }) })).json();
    users.push(created.id);
  }
  const [her, off] = users;
  const template = 'Hola {nombre}, te recuerdo tu cita del {dia} a las {hora} ({modalidad}). Si no puedes venir, avísame cuanto antes. Un saludo, Jennifer';
  await insert('settings', { owner: her, data: { reminders: { template, windowHours: 48, emailAuto: true }, fiscal: { email: 'consulta@example.test' } } });
  await insert('settings', { owner: off, data: { reminders: { template, windowHours: 48, emailAuto: false } } });
  const patient = (id: string, name: string, extra: Record<string, unknown>) => ({ id, number: 1, name, status: 'active', dni: null, modality: 'online', priceCents: 6000, defaultPayment: null, since: null, ...extra });
  for (const owner of users) {
    await insert('patients', { owner, id: 'e2e-ana', data: patient('e2e-ana', 'Ana Prueba Ruiz', { email: `ana.${owner.slice(0, 8)}@example.test` }) });
  }
  // Two minors: one whose tutor has an address, one whose tutor has none (only the child's own, never used).
  await insert('patients', { owner: her, id: 'e2e-dani', data: patient('e2e-dani', 'Dani Prueba Sanz', { email: 'dani@example.test', tutor: { name: 'Luis Prueba', dni: null, email: 'luis@example.test' } }) });
  await insert('patients', { owner: her, id: 'e2e-pablo', data: patient('e2e-pablo', 'Pablo Prueba Gil', { email: 'pablo@example.test', tutor: { name: 'Marta Prueba', dni: null } }) });
  const session = (id: string, at: { date: string; time: string }, extra: Record<string, unknown> = {}) => ({ id, patientId: 'e2e-ana', date: at.date, time: at.time, modality: 'inPerson', priceCents: 6000, status: 'upcoming', payment: null, source: 'panel', ...extra });
  const in30 = madrid(30);
  await insert('sessions', { owner: her, id: 'e2e-30h', data: session('e2e-30h', in30) });
  await insert('sessions', { owner: her, id: 'e2e-60h', data: session('e2e-60h', madrid(60)) });
  await insert('sessions', { owner: her, id: 'e2e-sent', data: session('e2e-sent', madrid(20), { remindedAt: '2026-11-01T10:00:00.000Z', reminderChannel: 'whatsapp' }) });
  await insert('sessions', { owner: off, id: 'e2e-30h', data: session('e2e-30h', in30) });
  await insert('sessions', { owner: her, id: 'e2e-dani-30h', data: session('e2e-dani-30h', in30, { patientId: 'e2e-dani' }) });
  await insert('sessions', { owner: her, id: 'e2e-pablo-30h', data: session('e2e-pablo-30h', in30, { patientId: 'e2e-pablo' }) });

  check(sql(`select schedule from cron.job where jobname = 'eden-reminders';`) === '*/15 * * * *', 'pg_cron wakes the reminders every 15 minutes');
  // What the cron runs: pg_net calls reminder-drain with the Vault key.
  sql('select public.reminders_wake();');
  await until(async () => reminded(her, 'e2e-30h'), (v) => v.endsWith('|email'), 'the session 30 hours ahead is marked reminded by email');
  // That run is over once its last due session (the minor's, after Ana's in id order) is marked too.
  await until(async () => reminded(her, 'e2e-dani-30h'), (v) => v.endsWith('|email'), 'and so is the minor\'s');
  const first = await drain();
  check(first.status === 'ok' && first.sent === 0 && first.failed === 0, `a second run has nothing left to send (${JSON.stringify(first)})`);
  const to = (address: string) => stub.state.emails.filter((m) => m.to === address);
  check(to(`ana.${her.slice(0, 8)}@example.test`).length === 1, 'the session 30 hours ahead got exactly one email');
  const [mail] = to(`ana.${her.slice(0, 8)}@example.test`);
  check(mail?.to === `ana.${her.slice(0, 8)}@example.test` && mail?.from === 'Consulta <citas@example.test>' && mail?.subject === 'Recordatorio de tu cita' && mail?.reply_to === 'consulta@example.test', 'to her patient, from the sender, replies to her');
  check(typeof mail?.text === 'string' && mail.text.startsWith('Hola Ana, te recuerdo tu cita del ') && mail.text.includes(`a las ${in30.time} (Presencial)`), `with her text filled in (${mail?.text})`);
  check(reminded(her, 'e2e-60h') === '|', 'the session 60 hours ahead is not reminded');
  const [tutorMail] = to('luis@example.test');
  check(to('luis@example.test').length === 1 && tutorMail.text.startsWith('Hola Luis, te recuerdo la cita de Dani del ') && reminded(her, 'e2e-dani-30h').endsWith('|email'), `a minor's goes to the tutor, with the minors' template (${tutorMail?.text})`);
  check(to('pablo@example.test').length === 0 && to('dani@example.test').length === 0 && reminded(her, 'e2e-pablo-30h') === '|', 'never to a child\'s own address: a minor whose tutor has none gets no email');
  check(stub.state.emails.length === 2, `two emails in all (${stub.state.emails.length})`);
  check(reminded(her, 'e2e-sent') === '2026-11-01T10:00:00.000Z|whatsapp', 'the one she already reminded by WhatsApp is left as it was');
  check(reminded(off, 'e2e-30h') === '|', 'an account with automatic email off gets none');

  // A provider outage: nothing is marked, and the next run sends it.
  await insert('sessions', { owner: her, id: 'e2e-20h', data: session('e2e-20h', madrid(20)) });
  stub.state.resendDown = 1;
  const down = await drain();
  check(down.sent === 0 && down.failed === 1 && reminded(her, 'e2e-20h') === '|', `a failed send leaves the session unmarked (${JSON.stringify(down)})`);
  const again = await drain();
  check(again.sent === 1 && reminded(her, 'e2e-20h').endsWith('|email') && stub.state.emails.length === 3, `and the next run sends it (${JSON.stringify(again)})`);
} catch (error) {
  failed++;
  console.log('FAIL  run stopped:', error instanceof Error ? error.message : error);
} finally {
  try {
    for (const owner of users) {
      sql(`delete from public.sessions where owner = '${owner}'; delete from public.patients where owner = '${owner}'; delete from public.settings where owner = '${owner}';`);
      check((await fetch(`${API}/auth/v1/admin/users/${owner}`, { method: 'DELETE', headers: admin })).ok, 'a throwaway user is removed');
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
  if (failed) console.log(serveLog.split('\n').filter((line) => /\[[a-z-]+\]/.test(line)).slice(-20).join('\n'));
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
}
