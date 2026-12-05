import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The storage module against a fake Supabase client and a fake XMLHttpRequest: paths, names, types and sizes, the
// messages she reads, and the files op the store sends after deleting a patient (remote.ts).

interface Stored {
  size: number;
  type: string;
  created: string;
}

const fake = vi.hoisted(() => ({
  objects: new Map<string, { size: number; type: string; created: string }>(),
  /** Patients the server still has. */
  patients: new Set<string>(),
  session: { user: { id: 'user-a' }, access_token: 'token-a' } as { user: { id: string }; access_token: string } | null,
  /** The next storage call fails with this status (0: unreachable). */
  failure: null as number | null,
  /** Objects a list call returns at most, to make removal take several rounds. */
  page: 1000,
  calls: [] as { op: string; args: unknown[] }[],
}));

function fail() {
  const status = fake.failure;
  if (status === null) return null;
  fake.failure = null;
  return status === 0 ? { name: 'StorageUnknownError', message: 'Failed to fetch' } : { name: 'StorageApiError', message: 'refused', status, statusCode: String(status) };
}

vi.mock('./client', () => ({
  project: () => ({ url: 'https://ref.supabase.co', key: 'sb_publishable_test' }),
  db: () => ({
    auth: { getSession: async () => ({ data: { session: fake.session } }) },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          eq: async (_column: string, id: string) => ({ data: table === 'patients' && fake.patients.has(id) ? [{ id }] : [], error: null, status: 200 }),
        }),
      }),
    }),
    storage: {
      from: (bucket: string) => ({
        list: async (folder: string, options: unknown) => {
          fake.calls.push({ op: 'list', args: [bucket, folder, options] });
          const error = fail();
          if (error) return { data: null, error };
          const prefix = `${folder}/`;
          const below = [...fake.objects].filter(([path]) => path.startsWith(prefix)).map(([path, meta]) => [path.slice(prefix.length), meta] as const);
          const folders = [...new Set(below.filter(([rest]) => rest.includes('/')).map(([rest]) => rest.split('/')[0]))].map((name) => ({ id: null, name, created_at: null, metadata: null }));
          const files = below
            .filter(([rest]) => !rest.includes('/'))
            .sort((a, b) => b[1].created.localeCompare(a[1].created))
            .map(([name, meta]) => ({ id: `id-${name}`, name, created_at: meta.created, metadata: { size: meta.size, mimetype: meta.type } }));
          return { data: [...folders, ...files].slice(0, fake.page), error: null };
        },
        remove: async (paths: string[]) => {
          fake.calls.push({ op: 'remove', args: [bucket, paths] });
          const error = fail();
          if (error) return { data: null, error };
          const removed = paths.filter((p) => fake.objects.delete(p));
          return { data: removed.map((name) => ({ name })), error: null };
        },
        createSignedUrl: async (path: string, seconds: number, options: unknown) => {
          fake.calls.push({ op: 'createSignedUrl', args: [bucket, path, seconds, options] });
          const error = fail();
          return error ? { data: null, error } : { data: { signedUrl: `https://ref.supabase.co/storage/v1/object/sign/${bucket}/${path}?token=t` }, error: null };
        },
        download: async (path: string) => {
          const error = fail();
          const meta = fake.objects.get(path);
          return error || !meta ? { data: null, error: error ?? { name: 'StorageApiError', status: 404 } } : { data: new Blob([new Uint8Array(meta.size).fill(7)]), error: null };
        },
      }),
    },
  }),
}));

/** An XMLHttpRequest that answers as `FakeXhr.answer` says, reporting progress at half and at the end. */
class FakeXhr {
  static answer: { status: number; body: string } | 'network' = { status: 200, body: '{"Key":"x"}' };
  static sent: FakeXhr[] = [];
  method = '';
  url = '';
  headers: Record<string, string> = {};
  body: Blob | null = null;
  status = 0;
  responseText = '';
  upload: { onprogress: ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: Blob) {
    this.body = body;
    FakeXhr.sent.push(this);
    queueMicrotask(() => {
      const answer = FakeXhr.answer;
      if (answer === 'network') return this.onerror?.();
      this.upload.onprogress?.({ lengthComputable: true, loaded: body.size / 2, total: body.size });
      this.upload.onprogress?.({ lengthComputable: true, loaded: body.size, total: body.size });
      this.status = answer.status;
      this.responseText = answer.body;
      this.onload?.();
    });
  }
}

const put = (path: string, meta: Partial<Stored> = {}) => fake.objects.set(path, { size: 2048, type: 'application/pdf', created: '2026-11-20T10:00:00.000Z', ...meta });
const pdf = (name: string, size = 1000, type = 'application/pdf') => new File([new Uint8Array(size)], name, { type });
const uuid = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';

beforeEach(() => {
  fake.objects.clear();
  fake.patients.clear();
  fake.session = { user: { id: 'user-a' }, access_token: 'token-a' };
  fake.failure = null;
  fake.page = 1000;
  fake.calls = [];
  FakeXhr.answer = { status: 200, body: '{"Key":"x"}' };
  FakeXhr.sent = [];
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
});
afterEach(() => vi.unstubAllGlobals());

describe('what she may upload', () => {
  it('takes PDFs and phone photos up to 10 MB, by type or, when the browser gives none, by extension', async () => {
    const { contentType, fileProblem, MAX_BYTES } = await import('./files');
    expect(contentType({ name: 'consentimiento.pdf', type: 'application/pdf' })).toBe('application/pdf');
    expect(contentType({ name: 'IMG_0001.HEIC', type: '' })).toBe('image/heic');
    expect(contentType({ name: 'foto.webp', type: 'image/webp' })).toBe('image/webp');
    expect(contentType({ name: 'animado.gif', type: 'image/gif' })).toBeNull();
    expect(contentType({ name: 'notas.docx', type: '' })).toBeNull();
    // The name must carry an accepted extension: a renamed program sent as a PDF is refused.
    expect(contentType({ name: 'disfrazado.exe', type: 'application/pdf' })).toBeNull();
    expect(contentType({ name: 'sin extension', type: 'application/pdf' })).toBeNull();
    expect(fileProblem({ name: 'a.pdf', type: 'application/pdf', size: MAX_BYTES })).toBeNull();
    expect(fileProblem({ name: 'a.pdf', type: 'application/pdf', size: MAX_BYTES + 1 })).toBe('No se pudo subir: el archivo pasa de 10 MB');
    expect(fileProblem({ name: 'a.gif', type: 'image/gif', size: 10 })).toBe('No se pudo subir: solo PDF o fotos (JPG, PNG, HEIC o WEBP)');
  });

  it('names every object with characters storage accepts, keeping what she can read', async () => {
    const { safeName, shownName } = await import('./files');
    expect(safeName('Consentimiento informado (firmado).PDF')).toBe('Consentimiento informado (firmado).pdf');
    // Accents, ñ and the rest are kept, written as storage accepts them, and come back as she wrote them.
    expect(safeName('foto ñandú.png')).toBe('foto @f1;and@fa;.png');
    expect(shownName(`${crypto.randomUUID()}-${safeName('Información del año (copia) — final.pdf')}`)).toBe('Información del año (copia) — final.pdf');
    expect(shownName(safeName('😀.pdf'))).toBe('😀.pdf');
    expect(shownName(safeName('a@41;b.pdf'))).toBe('a@41;b.pdf');
    expect(safeName('../../secreto')).not.toContain('/');
    expect(safeName('.pdf')).toBe('documento.pdf');
    // Old names (before accents were kept) read as they are.
    expect(shownName('0b4c3d2e-1f2a-4b3c-8d4e-5f6a7b8c9d0e-Informacion ano.pdf')).toBe('Informacion ano.pdf');
    fc.assert(
      fc.property(fc.string({ maxLength: 300, unit: 'grapheme' }), (name) => {
        const safe = safeName(name);
        const shown = shownName(safe);
        const tidy = name.normalize('NFC').replace(/\s+/g, ' ').trim();
        return (
          // Storage's key rule (storage-api isValidKey), never a hidden or empty name, bounded length.
          /^[A-Za-z0-9 ._()@;-]+$/.test(safe) && !safe.startsWith('.') && safe.length <= 411 &&
          // Short plain names come back exactly.
          (tidy.length > 40 || /[\/\\\u0000-\u001f\u007f]/.test(tidy) || /^[\s.-]|[\s.-]$/.test(tidy.replace(/\.[A-Za-z0-9]{1,10}$/, '')) || shown.toLowerCase() === tidy.toLowerCase() || shown === 'documento' + tidy.toLowerCase())
        );
      }),
    );
  });
});

describe('a patient\'s documents', () => {
  it('lists the patient\'s folder newest first, without folders, placeholders or the uuid in the name', async () => {
    const { listFiles } = await import('./files');
    put(`user-a/p1/${uuid}-consentimiento.pdf`, { created: '2026-11-20T10:00:00.000Z', size: 120_000 });
    put(`user-a/p1/${uuid.replace('1b4e', '2c5f')}-foto.jpg`, { created: '2026-11-25T10:00:00.000Z', type: 'image/jpeg' });
    put('user-a/p1/.emptyFolderPlaceholder');
    put('user-a/p1/sub/x.pdf');
    put(`user-a/p2/${uuid}-otro.pdf`);
    const files = await listFiles('p1');
    expect(files).toEqual([
      { path: `user-a/p1/${uuid.replace('1b4e', '2c5f')}-foto.jpg`, name: 'foto.jpg', size: 2048, createdAt: '2026-11-25T10:00:00.000Z', type: 'image/jpeg' },
      { path: `user-a/p1/${uuid}-consentimiento.pdf`, name: 'consentimiento.pdf', size: 120_000, createdAt: '2026-11-20T10:00:00.000Z', type: 'application/pdf' },
    ]);
    expect(fake.calls[0].args).toEqual(['patient-files', 'user-a/p1', { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } }]);
  });

  it('uploads to <her id>/<patient>/<uuid>-<safe name> with her session, reporting progress', async () => {
    const { uploadFile } = await import('./files');
    const progress: number[] = [];
    const stored = await uploadFile('p1', pdf('Consentimiento Lucía.pdf', 4000), (p) => progress.push(p));
    const [request] = FakeXhr.sent;
    expect(request.method).toBe('POST');
    expect(request.url).toMatch(/^https:\/\/ref\.supabase\.co\/storage\/v1\/object\/patient-files\/user-a\/p1\/[0-9a-f-]{36}-Consentimiento%20Luc%40ed%3Ba\.pdf$/);
    expect(request.headers).toEqual({ authorization: 'Bearer token-a', apikey: 'sb_publishable_test', 'content-type': 'application/pdf', 'x-upsert': 'false', 'cache-control': 'max-age=3600' });
    expect(progress).toEqual([0.5, 1]);
    expect(stored).toMatchObject({ name: 'Consentimiento Lucía.pdf', size: 4000, type: 'application/pdf' });
    expect(stored.path).toMatch(/^user-a\/p1\/[0-9a-f-]{36}-Consentimiento Luc@ed;a\.pdf$/);
    // A HEIC the browser could not type goes as image/heic, which the bucket accepts.
    await uploadFile('p1', pdf('IMG_0001.heic', 10, ''));
    expect(FakeXhr.sent[1].headers['content-type']).toBe('image/heic');
  });

  it('says why an upload failed, in her words', async () => {
    const { uploadFile, MAX_BYTES } = await import('./files');
    await expect(uploadFile('p1', pdf('grande.pdf', MAX_BYTES + 1))).rejects.toThrow('No se pudo subir: el archivo pasa de 10 MB');
    expect(FakeXhr.sent).toHaveLength(0);
    FakeXhr.answer = { status: 400, body: '{"statusCode":"413","error":"Payload too large","message":"The object exceeded the maximum allowed size"}' };
    await expect(uploadFile('p1', pdf('a.pdf'))).rejects.toThrow('No se pudo subir: el archivo pasa de 10 MB');
    FakeXhr.answer = { status: 400, body: '{"statusCode":"415","error":"invalid_mime_type"}' };
    await expect(uploadFile('p1', pdf('a.pdf'))).rejects.toThrow('No se pudo subir: solo PDF o fotos (JPG, PNG, HEIC o WEBP)');
    FakeXhr.answer = 'network';
    await expect(uploadFile('p1', pdf('a.pdf'))).rejects.toThrow('No se pudo subir: no hay conexión');
    FakeXhr.answer = { status: 500, body: '<html>' };
    await expect(uploadFile('p1', pdf('a.pdf'))).rejects.toThrow('No se pudo subir: inténtalo de nuevo');
    fake.session = null;
    await expect(uploadFile('p1', pdf('a.pdf'))).rejects.toThrow('No se pudo subir: vuelve a entrar');
  });

  it('downloads through a signed link of 60 seconds that names the file, never a public URL', async () => {
    const { downloadUrl } = await import('./files');
    const url = await downloadUrl({ path: `user-a/p1/${uuid}-consentimiento.pdf`, name: 'Consentimiento informado (firmado).pdf' });
    expect(url).toBe(`https://ref.supabase.co/storage/v1/object/sign/patient-files/user-a/p1/${uuid}-consentimiento.pdf?token=t&download=Consentimiento%20informado%20(firmado).pdf`);
    expect(fake.calls).toEqual([{ op: 'createSignedUrl', args: ['patient-files', `user-a/p1/${uuid}-consentimiento.pdf`, 60, undefined] }]);
  });

  it('deletes one document, and says so when storage removed nothing', async () => {
    const { deleteFile } = await import('./files');
    put('user-a/p1/a.pdf');
    await deleteFile('user-a/p1/a.pdf');
    expect(fake.objects.size).toBe(0);
    await expect(deleteFile('user-a/p1/a.pdf')).rejects.toThrow('No se pudo eliminar');
  });

  it('collects every document of the account for the backup', async () => {
    const { downloadAllFiles } = await import('./files');
    put(`user-a/p1/${uuid}-consentimiento.pdf`, { size: 3 });
    put(`user-a/p2/${uuid}-foto.jpg`, { size: 5 });
    const all = await downloadAllFiles();
    expect(all.map((d) => [d.patientId, d.name, d.bytes.length]).sort()).toEqual([
      ['p1', 'consentimiento.pdf', 3],
      ['p2', 'foto.jpg', 5],
    ]);
  });
});

describe('a deleted patient\'s documents (the store\'s files op)', () => {
  it('removes the whole folder once the patient is gone from the server, and nobody else\'s', async () => {
    const { send } = await import('./remote');
    fake.page = 2;
    for (const n of [1, 2, 3, 4, 5]) put(`user-a/p1/${n}.pdf`);
    put('user-a/p2/keep.pdf');
    await send('user-a', [{ kind: 'files', patientId: 'p1' }]);
    expect([...fake.objects.keys()]).toEqual(['user-a/p2/keep.pdf']);
  });

  it('keeps them when the server still has the patient (it refused the delete)', async () => {
    const { send } = await import('./remote');
    put('user-a/p1/a.pdf');
    fake.patients.add('p1');
    await send('user-a', [{ kind: 'files', patientId: 'p1' }]);
    expect(fake.objects.has('user-a/p1/a.pdf')).toBe(true);
    expect(fake.calls.filter((c) => c.op === 'remove')).toEqual([]);
  });

  it('fails as the store retries: later when storage is out of reach, never when it refuses for good', async () => {
    const { send, RemoteError } = await import('./remote');
    put('user-a/p1/a.pdf');
    fake.failure = 0;
    const unreachable = await send('user-a', [{ kind: 'files', patientId: 'p1' }]).catch((e: unknown) => e);
    expect(unreachable).toBeInstanceOf(RemoteError);
    expect((unreachable as InstanceType<typeof RemoteError>).retryable).toBe(true);
    fake.failure = 403;
    const refused = await send('user-a', [{ kind: 'files', patientId: 'p1' }]).catch((e: unknown) => e);
    expect((refused as InstanceType<typeof RemoteError>).retryable).toBe(false);
    expect(fake.objects.has('user-a/p1/a.pdf')).toBe(true);
  });
});
