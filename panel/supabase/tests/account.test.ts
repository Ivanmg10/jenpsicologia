import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accountContents, deleteAccount, documentsIn } from '../../scripts/account.ts';
import { seed } from '../../src/store/seed';

// Deleting an account (scripts/delete-account.mjs) on the local stack: nothing of hers stays, in the database or in
// the patient-files bucket, another account keeps everything, and an account with invoices is refused untouched.
//   npx --yes supabase@3.1.0 start && npm run test:db

const status = JSON.parse(execFileSync('npx', ['--yes', 'supabase@3.1.0', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(status.API_URL, status.SECRET_KEY, options);
const BUCKET = 'patient-files';
const practice = seed(new Date(2026, 10, 23));
const pdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');

/** An account with an invented practice: settings, patients, sessions, tasks and a document in two patients' folders. */
async function account(): Promise<{ id: string; client: SupabaseClient }> {
  const email = `cuenta-${randomUUID()}@example.test`;
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const client = createClient(status.API_URL, status.PUBLISHABLE_KEY, options);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  const id = data.user.id;
  const rows = (list: { id: string }[]) => list.map((item) => ({ owner: id, id: item.id, data: item }));
  for (const result of await Promise.all([
    client.rpc('save_settings', { patch: practice.settings }),
    client.from('patients').upsert(rows(practice.patients)),
    client.from('sessions').upsert(rows(practice.sessions)),
    client.from('tasks').upsert(rows(practice.tasks)),
  ])) {
    if (result.error) throw result.error;
  }
  for (const patient of practice.patients.slice(0, 2)) {
    const upload = await client.storage.from(BUCKET).upload(`${id}/${patient.id}/${randomUUID()}-Consentimiento.pdf`, pdf, { contentType: 'application/pdf' });
    if (upload.error) throw upload.error;
  }
  return { id, client };
}

let her: Awaited<ReturnType<typeof account>>;
let other: Awaited<ReturnType<typeof account>>;

beforeAll(async () => {
  [her, other] = await Promise.all([account(), account()]);
});

afterAll(async () => {
  await deleteAccount(admin, other.id);
});

describe('deleting an account', () => {
  it('leaves nothing of hers: no document, no row, no sign-in', async () => {
    expect(await accountContents(admin, her.id)).toMatchObject({ documents: 2 });
    expect(await deleteAccount(admin, her.id)).toEqual({ documents: 2 });
    expect(await documentsIn(admin, her.id)).toEqual([]);
    expect((await admin.storage.from(BUCKET).list(her.id)).data).toEqual([]);
    const { rows } = await accountContents(admin, her.id);
    expect(Object.values(rows).every((n) => n === 0)).toBe(true);
    expect((await admin.auth.admin.getUserById(her.id)).error).not.toBeNull();
  });

  it('keeps every document and row of another account', async () => {
    const { rows, documents } = await accountContents(admin, other.id);
    expect(documents).toBe(2);
    expect(rows).toMatchObject({ patients: practice.patients.length, sessions: practice.sessions.length, tasks: practice.tasks.length, settings: 1 });
  });

  it('refuses an account with issued invoices and touches nothing', async () => {
    const invoiced = await account();
    try {
      // One invoice of the invented history, written the way scripts/seed-staging.mjs writes it.
      const [invoice] = practice.invoices;
      const issued = await admin.from('invoices').insert({ owner: invoiced.id, number: invoice.number, series: invoice.series, year: invoice.year, sequence: invoice.sequence, data: invoice });
      expect(issued.error).toBeNull();
      const before = await accountContents(admin, invoiced.id);
      expect(before.rows.invoices).toBe(1);
      await expect(deleteAccount(admin, invoiced.id)).rejects.toThrow(/kept/);
      expect(await accountContents(admin, invoiced.id)).toEqual(before);
    } finally {
      // Invoices are append-only for every role: a test account's go with triggers off, the way the notes delete one.
      execFileSync('psql', [status.DB_URL, '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-c', `begin; set local session_replication_role = replica; delete from public.verifactu_records where owner = '${invoiced.id}'; delete from public.invoices where owner = '${invoiced.id}'; commit;`]);
      await deleteAccount(admin, invoiced.id);
    }
  });
});
