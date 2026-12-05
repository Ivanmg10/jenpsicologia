import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteAccount } from '../../scripts/account.ts';

// Patient documents (supabase/migrations/20261130130000_patient_files.sql) through the Storage API the panel uses, on
// the local stack: the bucket's limits, and its policies both ways, as she and as another account.
//   npx --yes supabase@3.1.0 start && npm run test:db

const status = JSON.parse(execFileSync('npx', ['--yes', 'supabase@3.1.0', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(status.API_URL, status.SECRET_KEY, options);
const BUCKET = 'patient-files';

async function account(): Promise<{ id: string; client: SupabaseClient }> {
  const email = `documentos-${randomUUID()}@example.test`;
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const client = createClient(status.API_URL, status.PUBLISHABLE_KEY, options);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { id: data.user.id, client };
}

// An invented consent form: a minimal PDF, no real data.
const pdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
let her: Awaited<ReturnType<typeof account>>;
let other: Awaited<ReturnType<typeof account>>;
let path: string;

beforeAll(async () => {
  [her, other] = await Promise.all([account(), account()]);
  path = `${her.id}/paciente-1/${randomUUID()}-Consentimiento informado.pdf`;
  const { error } = await her.client.storage.from(BUCKET).upload(path, pdf, { contentType: 'application/pdf' });
  expect(error).toBeNull();
});

// Both accounts go with whatever a failed test left in their folders, so repeated runs leave nothing behind.
afterAll(async () => {
  await Promise.all([her, other].filter(Boolean).map((a) => deleteAccount(admin, a.id)));
});

describe('the patient-files bucket', () => {
  it('is private, takes at most 10 MB, and only PDFs and photos', async () => {
    const { data, error } = await admin.storage.getBucket(BUCKET);
    expect(error).toBeNull();
    expect(data).toMatchObject({ public: false, file_size_limit: 10 * 1024 * 1024 });
    expect([...(data?.allowed_mime_types ?? [])].sort()).toEqual(['application/pdf', 'image/heic', 'image/heif', 'image/jpeg', 'image/png', 'image/webp']);
    const big = await her.client.storage.from(BUCKET).upload(`${her.id}/paciente-1/grande.pdf`, new Uint8Array(10 * 1024 * 1024 + 1), { contentType: 'application/pdf' });
    expect(big.error).not.toBeNull();
    expect((big.error as { statusCode?: string }).statusCode).toBe('413');
    const text = await her.client.storage.from(BUCKET).upload(`${her.id}/paciente-1/notas.txt`, new TextEncoder().encode('hola'), { contentType: 'text/plain' });
    expect((text.error as { statusCode?: string }).statusCode).toBe('415');
  });

  it('checks the owner folder on every operation, delete and update included (storage also needs select to delete, which hides a lax delete policy from the tests below)', () => {
    const rows = execFileSync('psql', [status.DB_URL, '-X', '-At', '-F', '|', '-c', "select cmd, coalesce(qual, ''), coalesce(with_check, '') from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'patient_files_%' order by cmd"], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .map((line) => line.split('|'));
    const owner = "((bucket_id = 'patient-files'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))";
    expect(rows).toEqual([
      ['DELETE', owner, ''],
      ['INSERT', '', owner],
      ['SELECT', owner, ''],
      ['UPDATE', owner, owner],
    ]);
  });

  it('never serves a document at a public URL', async () => {
    const { data } = her.client.storage.from(BUCKET).getPublicUrl(path);
    expect((await fetch(data.publicUrl)).ok).toBe(false);
  });
});

describe('her own documents', () => {
  it('lists, downloads and signs a one-minute link to them', async () => {
    const list = await her.client.storage.from(BUCKET).list(`${her.id}/paciente-1`);
    expect(list.error).toBeNull();
    expect(list.data?.map((o) => o.name)).toEqual([path.split('/')[2]]);
    const download = await her.client.storage.from(BUCKET).download(path);
    expect(new Uint8Array(await download.data!.arrayBuffer())).toEqual(pdf);
    const signed = await her.client.storage.from(BUCKET).createSignedUrl(path, 60, { download: 'Consentimiento informado.pdf' });
    expect(signed.error).toBeNull();
    const response = await fetch(signed.data!.signedUrl);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toContain('attachment');
  });

  it('only under her own folder: a path that starts with another account, or with none, is refused', async () => {
    for (const elsewhere of [`${other.id}/paciente-1/x.pdf`, 'paciente-1/x.pdf', `x-${her.id}/paciente-1/x.pdf`]) {
      const { error } = await her.client.storage.from(BUCKET).upload(elsewhere, pdf, { contentType: 'application/pdf' });
      expect(error, elsewhere).not.toBeNull();
    }
  });
});

describe('another account', () => {
  it('cannot list her documents', async () => {
    for (const folder of [her.id, `${her.id}/paciente-1`]) {
      const { data, error } = await other.client.storage.from(BUCKET).list(folder);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
  });

  it('cannot read them, nor sign a link to them', async () => {
    expect((await other.client.storage.from(BUCKET).download(path)).error).not.toBeNull();
    expect((await other.client.storage.from(BUCKET).createSignedUrl(path, 60)).error).not.toBeNull();
  });

  it('cannot write into her folder, overwrite, move or copy her documents', async () => {
    const bucket = other.client.storage.from(BUCKET);
    expect((await bucket.upload(`${her.id}/paciente-1/intruso.pdf`, pdf, { contentType: 'application/pdf' })).error).not.toBeNull();
    expect((await bucket.upload(path, pdf, { contentType: 'application/pdf', upsert: true })).error).not.toBeNull();
    expect((await bucket.move(path, `${other.id}/robado.pdf`)).error).not.toBeNull();
    expect((await bucket.copy(path, `${other.id}/copia.pdf`)).error).not.toBeNull();
    const mine = await her.client.storage.from(BUCKET).list(`${her.id}/paciente-1`);
    expect(mine.data?.map((o) => o.name)).toEqual([path.split('/')[2]]);
    expect((await admin.storage.from(BUCKET).list(other.id)).data).toEqual([]);
  });

  it('cannot delete them', async () => {
    const { data } = await other.client.storage.from(BUCKET).remove([path]);
    expect(data ?? []).toEqual([]);
    expect((await her.client.storage.from(BUCKET).download(path)).error).toBeNull();
  });

  it('nor can anyone signed out', async () => {
    const anon = createClient(status.API_URL, status.PUBLISHABLE_KEY, options).storage.from(BUCKET);
    expect((await anon.list(`${her.id}/paciente-1`)).data ?? []).toEqual([]);
    expect((await anon.download(path)).error).not.toBeNull();
    expect((await anon.upload(`${her.id}/paciente-1/anon.pdf`, pdf, { contentType: 'application/pdf' })).error).not.toBeNull();
  });
});

describe('deleting', () => {
  it('she removes her own document', async () => {
    const { data, error } = await her.client.storage.from(BUCKET).remove([path]);
    expect(error).toBeNull();
    expect(data?.map((o) => o.name)).toEqual([path]);
    expect((await her.client.storage.from(BUCKET).list(`${her.id}/paciente-1`)).data).toEqual([]);
  });
});
