import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { advanceSeries, seriesNumbering } from '../../src/domain/numbering';
import { buildRectification } from '../../src/domain/rectify';
import type { Invoice, Settings } from '../../src/domain/types';
import { registerInvoices, type VerifactuState } from '../../src/domain/verifactu';
import { changesFlow } from '../../src/store';
import { seed } from '../../src/store/seed';

// The core migration through the API the panel uses (PostgREST, RPC, Realtime) on the local stack:
//   npx --yes supabase@3.1.0 start && npm run test:db

const status = JSON.parse(execFileSync('npx', ['--yes', 'supabase@3.1.0', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(status.API_URL, status.SECRET_KEY, options);

async function account(): Promise<{ id: string; device: () => Promise<SupabaseClient> }> {
  const email = `prueba-${randomUUID()}@example.test`;
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  return {
    id: data.user.id,
    async device() {
      const client = createClient(status.API_URL, status.PUBLISHABLE_KEY, options);
      const { error: signInError } = await client.auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;
      return client;
    },
  };
}

/** A database session of its own (psql), driven one statement at a time: run() resolves with what that statement printed. */
function session() {
  const psql = spawn('psql', [status.DB_URL, '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'], { stdio: ['pipe', 'pipe', 'inherit'] });
  let out = '';
  let turn = 0;
  const pending = new Map<string, (text: string) => void>();
  psql.stdout.on('data', (chunk) => {
    out += chunk;
    for (const [marker, resolve] of pending) {
      const at = out.indexOf(marker);
      if (at === -1) continue;
      resolve(out.slice(0, at).trim());
      out = out.slice(at + marker.length);
      pending.delete(marker);
    }
  });
  const exited = new Promise<never>((_, reject) => psql.on('exit', (code) => reject(new Error(`psql exited with ${code}`))));
  return {
    run(sql: string): Promise<string> {
      const marker = `__done_${turn++}__`;
      const done = new Promise<string>((resolve) => pending.set(marker, resolve));
      psql.stdin.write(`${sql}\n\\echo ${marker}\n`);
      return Promise.race([done, exited]);
    },
    /** The session as her signed-in account, as PostgREST runs the panel's calls. */
    as(user: string) {
      return this.run(`set role authenticated; select set_config('request.jwt.claims', '{"sub":"${user}","role":"authenticated"}', false);`);
    },
    end: () => psql.kill(),
  };
}

const practice = seed(new Date(2026, 10, 23));
const firstYear = practice.invoices[0].year;
const run = practice.invoices.filter((i) => i.year === firstYear).slice(0, 4);
const settings = { ...practice.settings, numbering: { ...practice.settings.numbering, last: null } };
let a: Awaited<ReturnType<typeof account>>;
let b: Awaited<ReturnType<typeof account>>;
let phone: SupabaseClient;
let laptop: SupabaseClient;
let other: SupabaseClient;

beforeAll(async () => {
  [a, b] = await Promise.all([account(), account()]);
  [phone, laptop, other] = await Promise.all([a.device(), a.device(), b.device()]);
  const rows = (list: { id: string }[]) => list.map((item) => ({ owner: a.id, id: item.id, data: item }));
  for (const result of await Promise.all([
    phone.rpc('save_settings', { patch: settings }),
    phone.from('patients').upsert(rows(practice.patients)),
    phone.from('sessions').upsert(rows(practice.sessions)),
    phone.from('tasks').upsert(rows(practice.tasks)),
  ])) {
    expect(result.error).toBeNull();
  }
});

describe('another account', () => {
  it('reads none of her rows', async () => {
    for (const table of ['patients', 'sessions', 'tasks', 'settings', 'invoices', 'verifactu_records']) {
      const { data, error } = await other.from(table).select('owner');
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
  });

  it('writes none of her rows', async () => {
    const lucia = practice.patients[0];
    const insert = await other.from('patients').insert({ owner: a.id, id: 'x', data: lucia });
    expect(insert.error?.code).toBe('42501');
    const update = await other.from('patients').update({ data: { ...lucia, name: 'Cambiado' } }).eq('id', lucia.id).select();
    expect(update.data).toEqual([]);
    const remove = await other.from('sessions').delete().eq('owner', a.id).select();
    expect(remove.data).toEqual([]);
    const { data } = await phone.from('patients').select('data').eq('id', lucia.id).single();
    expect(data?.data.name).toBe(lucia.name);
    // Her to-do list, the same way (20261130120000_tasks.sql).
    const [first] = practice.tasks;
    expect((await other.from('tasks').insert({ owner: a.id, id: 'x', data: first })).error?.code).toBe('42501');
    expect((await other.from('tasks').update({ data: { ...first, text: 'Cambiada' } }).eq('id', first.id).select()).data).toEqual([]);
    expect((await other.from('tasks').delete().eq('owner', a.id).select()).data).toEqual([]);
    const tasks = await phone.from('tasks').select('data').order('id');
    expect(tasks.data?.map((row) => row.data)).toEqual([...practice.tasks].sort((x, y) => x.id.localeCompare(y.id)));
    expect((await phone.from('sessions').select('id', { count: 'exact', head: true })).count).toBe(practice.sessions.length);
  });
});

describe('issue_invoices', () => {
  // Where her practice stands after each run a test issued: what the next run is built on, as the store builds it.
  let issued: Invoice[] = [];
  let chain: VerifactuState = practice.verifactu;
  let current: Settings = settings;
  const now = new Date(2026, 10, 23, 12);
  const accept = (registered: Awaited<ReturnType<typeof registerInvoices>>) => {
    issued = [...issued, ...registered.invoices];
    chain = registered.state;
    current = advanceSeries(current, registered.invoices);
  };
  /** Sends a run from `device`, stating the last number of every series it uses. */
  const issue = async (device: SupabaseClient, invoices: Invoice[]) => {
    const registered = await registerInvoices(chain, invoices, current, now);
    const series = [...new Set(invoices.map((i) => i.series))];
    const result = await device.rpc('issue_invoices', {
      expected_last: Object.fromEntries(series.map((s) => [s, seriesNumbering(current, s).last])),
      expected_hash: chain.lastHash,
      invoices: registered.invoices,
      records: registered.state.records.slice(chain.records.length),
    });
    return { result, registered };
  };
  /** A rectificativa that corrects the name on `original`, numbered from where her series stand. */
  const rectify = (original: Invoice, name: string) =>
    buildRectification(original, { billTo: { ...original.billTo, name }, lines: original.lines, retentionPercent: original.retention?.percent ?? 0 }, 'data', issued, current, '2026-11-23');
  const storedSettings = async () => (await laptop.from('settings').select('data').single()).data?.data as Settings;

  it('lets one of several devices issuing the same run at once through, and refuses the others as a conflict', async () => {
    const { invoices, state } = await registerInvoices(practice.verifactu, run, settings, new Date(2026, 10, 23));
    const request = { expected_last: { general: null, clinic: null }, expected_hash: null, invoices, records: state.records };
    const results = await Promise.all([phone, laptop, phone, laptop].map((device) => device.rpc('issue_invoices', request)));
    expect(results.filter((r) => r.error === null)).toHaveLength(1);
    expect(results.filter((r) => r.error).map((r) => [r.status, r.error?.code])).toEqual([
      [409, 'PT409'],
      [409, 'PT409'],
      [409, 'PT409'],
    ]);

    const stored = await laptop.from('invoices').select('number, sequence').order('position');
    expect(stored.data).toEqual(run.map((i, index) => ({ number: i.number, sequence: index + 1 })));
    const records = await laptop.from('verifactu_records').select('seq, invoice_number, hash').order('seq');
    expect(records.data).toEqual(state.records.map((r, index) => ({ seq: index + 1, invoice_number: run[index].number, hash: r.Huella })));
    const numbering = await laptop.from('settings').select('data').single();
    expect(numbering.data?.data.numbering.last).toEqual({ year: firstYear, sequence: run.length });
    accept({ invoices, state });
  });

  it('keeps a series where its invoices left it, whatever a device that missed them saves', async () => {
    // Facturación open on the laptop since before the run, saved with four digits.
    const stale = { ...settings.numbering, digits: 4 };
    expect((await laptop.rpc('save_settings', { patch: { numbering: stale } })).error).toBeNull();
    expect((await storedSettings()).numbering).toEqual({ ...stale, last: { year: firstYear, sequence: run.length } });
    expect((await laptop.rpc('save_settings', { patch: { numbering: settings.numbering } })).error).toBeNull();
    expect((await storedSettings()).numbering.last).toEqual({ year: firstYear, sequence: run.length });
    // No way around save_settings: a direct write is refused, the VeriFactu mode is the panel's to set.
    const direct = await laptop.from('settings').update({ data: { ...settings, theme: 'noche' } }).eq('owner', a.id);
    expect(direct.error?.code).toBe('42501');
    expect((await laptop.from('settings').update({ verifactu_mode: 'registro' }).eq('owner', a.id)).error).toBeNull();
  });

  it('issues a rectificativa in its own series, stored from the start, and leaves the general one where it was', async () => {
    const { result, registered } = await issue(phone, [rectify(issued[0], 'Nombre corregido')]);
    expect(result.error).toBeNull();
    accept(registered);
    expect(registered.invoices.map((i) => [i.series, i.sequence, i.corrects])).toEqual([['rectification', 1, issued[0].number]]);
    const stored = await storedSettings();
    expect(stored.rectificationNumbering?.last).toEqual({ year: 2026, sequence: 1 });
    expect(stored.numbering.last).toEqual({ year: firstYear, sequence: run.length });
  });

  it('lets one of two devices issuing a rectificativa at once through, and refuses the other as a conflict', async () => {
    const attempts = await Promise.all([issue(phone, [rectify(issued[1], 'Desde el móvil')]), issue(laptop, [rectify(issued[2], 'Desde el portátil')])]);
    const through = attempts.filter((a) => a.result.error === null);
    expect(through).toHaveLength(1);
    expect(attempts.filter((a) => a.result.error).map((a) => [a.result.status, a.result.error?.code])).toEqual([[409, 'PT409']]);
    accept(through[0].registered);
    const stored = await laptop.from('invoices').select('sequence').eq('series', 'rectification').order('position');
    expect(stored.data).toEqual([{ sequence: 1 }, { sequence: 2 }]);
    expect((await storedSettings()).rectificationNumbering?.last).toEqual({ year: 2026, sequence: 2 });
  });

  it('keeps both series gapless when one call issues a general invoice and a rectificativa', async () => {
    // The history's next general invoice: the one after the run, which may open a new year.
    const next = practice.invoices[run.length];
    expect(next.sequence).toBe(next.year === firstYear ? run.length + 1 : 1);
    const { result, registered } = await issue(laptop, [next, rectify(issued[3], 'Otro nombre')]);
    expect(result.error).toBeNull();
    accept(registered);
    const stored = await phone.from('invoices').select('series, year, sequence').order('position');
    const inSeries = (series: Invoice['series']) => stored.data!.filter((i) => i.series === series).map(({ year, sequence }) => ({ year, sequence }));
    expect(inSeries('general')).toEqual([...run, next].map(({ year, sequence }) => ({ year, sequence })));
    expect(inSeries('rectification')).toEqual([1, 2, 3].map((sequence) => ({ year: 2026, sequence })));
    const { numbering, rectificationNumbering } = await storedSettings();
    expect([numbering.last, rectificationNumbering?.last]).toEqual([
      { year: next.year, sequence: next.sequence },
      { year: 2026, sequence: 3 },
    ]);
  });

  it('writes over no settings change another device saves while a run is issuing', async () => {
    const [settingsDevice, issuingDevice, observer] = [session(), session(), session()];
    try {
      await Promise.all([settingsDevice.as(a.id), issuingDevice.as(a.id)]);
      const pid = await issuingDevice.run('select pg_backend_pid();');
      // The other device's save holds her settings row, not committed yet.
      await settingsDevice.run(`begin; select 1 from public.save_settings('{"theme":"noche"}');`);
      const next = practice.invoices[run.length + 1];
      const registered = await registerInvoices(chain, [next], current, now);
      const json = (value: unknown) => `$j$${JSON.stringify(value)}$j$::jsonb`;
      const issuing = issuingDevice.run(
        `select number from public.issue_invoices(${json({ general: seriesNumbering(current, 'general').last })}, '${chain.lastHash}', ${json(registered.invoices)}, ${json(registered.state.records.slice(chain.records.length))});`,
      );
      // The run reaches the row and waits for that save to commit.
      await expect.poll(() => observer.run(`select wait_event_type from pg_stat_activity where pid = ${pid};`), { timeout: 10_000 }).toBe('Lock');
      await settingsDevice.run('commit;');
      expect(await issuing).toBe(next.number);
      accept(registered);
      const stored = await storedSettings();
      expect(stored.theme).toBe('noche');
      expect(stored.numbering.last).toEqual({ year: next.year, sequence: next.sequence });
    } finally {
      for (const s of [settingsDevice, issuingDevice, observer]) s.end();
    }
  });

  it('never lets the panel change or remove an issued invoice or record', async () => {
    const number = run[0].number;
    expect((await phone.from('invoices').update({ data: {} }).eq('number', number)).error?.code).toBe('42501');
    expect((await phone.from('invoices').delete().eq('number', number)).error?.code).toBe('42501');
    expect((await phone.from('invoices').insert({ number: 'X-1', series: 'general', year: 2026, sequence: 1, data: {} })).error?.code).toBe('42501');
    expect((await phone.from('verifactu_records').delete().eq('seq', 1)).error?.code).toBe('42501');
    // Not even the service role.
    expect((await admin.from('invoices').delete().eq('owner', a.id)).error?.code).toBe('23001');
  });

  it('keeps a patient an invoice names, and lets one without invoices go with their sessions', async () => {
    const invoiced = run[0].patientId!;
    const refused = await phone.from('patients').delete().eq('owner', a.id).eq('id', invoiced);
    expect(refused.error?.code).toBe('23503');
    const free = practice.patients.find((p) => !practice.invoices.some((i) => i.patientId === p.id))!;
    expect((await phone.from('patients').delete().eq('owner', a.id).eq('id', free.id)).error).toBeNull();
    expect((await phone.from('sessions').select('id', { count: 'exact', head: true }).eq('patient_id', free.id)).count).toBe(0);
  });

  it('lets a new account create its settings row, as the panel does on first sign-in', async () => {
    const fresh = await (await account()).device();
    const { data } = await fresh.auth.getUser();
    const created = await fresh.from('settings').upsert({ owner: data.user!.id, data: settings }, { onConflict: 'owner', ignoreDuplicates: true });
    expect(created.error).toBeNull();
    expect((await fresh.from('settings').select('data').single()).data?.data.numbering).toEqual(settings.numbering);
  });

  it('restores a copy only into an account without invoices', async () => {
    const result = await phone.rpc('restore_invoices', { invoices: [], records: [] });
    expect(result.error?.code).toBe('PT409');
  });
});

describe('tasks', () => {
  it('lets her tick, change and delete her own tasks from any of her devices', async () => {
    const task = { id: 'api-tarea', text: 'Llamar al colegio', done: false, createdAt: '2026-11-30T09:00:00.000Z' };
    expect((await phone.from('tasks').insert({ owner: a.id, id: task.id, data: task })).error).toBeNull();
    const ticked = await laptop.from('tasks').update({ data: { ...task, done: true } }).eq('owner', a.id).eq('id', task.id).select('data');
    expect(ticked.data).toEqual([{ data: { ...task, done: true } }]);
    expect((await laptop.from('tasks').delete().eq('owner', a.id).eq('id', task.id).select('id')).data).toEqual([{ id: task.id }]);
    expect((await phone.from('tasks').select('id').eq('id', task.id)).data).toEqual([]);
  });
});

describe('Realtime', () => {
  it('shows a change on her other device, and to no other account', async () => {
    const seen: { device: string; id: string }[] = [];
    // Ready once Realtime says changes flow, which comes after SUBSCRIBED (the store waits for the same message).
    const listen = (client: SupabaseClient, device: string) =>
      new Promise<() => void>((ready) => {
        const channel = client
          .channel(`prueba-${device}-${randomUUID()}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'patients' }, (payload) => seen.push({ device, id: String(payload.new.id) }))
          .on('system', {}, (message) => changesFlow(message) && ready(() => void client.removeChannel(channel)))
          .subscribe();
      });
    const stops = await Promise.all([listen(laptop, 'laptop'), listen(other, 'other')]);
    const arrived = (device: string, id: string) => expect.poll(() => seen.some((s) => s.device === device && s.id === id), { timeout: 10_000 }).toBe(true);

    expect((await phone.from('patients').insert({ owner: a.id, id: 'nueva', data: { ...practice.patients[0], id: 'nueva' } })).error).toBeNull();
    await arrived('laptop', 'nueva');
    // Realtime delivers in order: once the other account sees its own later insert, hers would have arrived first.
    expect((await other.from('patients').insert({ owner: b.id, id: 'suya', data: { ...practice.patients[0], id: 'suya' } })).error).toBeNull();
    await arrived('other', 'suya');
    expect(seen.filter((s) => s.device === 'other').map((s) => s.id)).toEqual(['suya']);
    for (const stop of stops) stop();
  }, 30_000);

  it('shows a new task on her other device, and to no other account', async () => {
    const seen: { device: string; id: string }[] = [];
    const listen = (client: SupabaseClient, device: string) =>
      new Promise<() => void>((ready) => {
        const channel = client
          .channel(`tareas-${device}-${randomUUID()}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tasks' }, (payload) => seen.push({ device, id: String(payload.new.id) }))
          .on('system', {}, (message) => changesFlow(message) && ready(() => void client.removeChannel(channel)))
          .subscribe();
      });
    const stops = await Promise.all([listen(laptop, 'laptop'), listen(other, 'other')]);
    const arrived = (device: string, id: string) => expect.poll(() => seen.some((s) => s.device === device && s.id === id), { timeout: 10_000 }).toBe(true);
    const task = (id: string) => ({ id, text: 'Tarea', done: false, createdAt: '2026-11-30T09:00:00.000Z' });
    expect((await phone.from('tasks').insert({ owner: a.id, id: 'rt-suya', data: task('rt-suya') })).error).toBeNull();
    await arrived('laptop', 'rt-suya');
    expect((await other.from('tasks').insert({ owner: b.id, id: 'rt-otra', data: task('rt-otra') })).error).toBeNull();
    await arrived('other', 'rt-otra');
    expect(seen.filter((s) => s.device === 'other').map((s) => s.id)).toEqual(['rt-otra']);
    for (const stop of stops) stop();
  }, 30_000);
});
