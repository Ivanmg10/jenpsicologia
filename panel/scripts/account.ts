import type { SupabaseClient } from '@supabase/supabase-js';

// Deleting an account and everything it holds, with the project's secret key (scripts/delete-account.mjs; the storage
// test cleans up with it). Invoices and VeriFactu records are kept for good (RD 1619/2012): an account with any is
// refused before anything goes. The rest goes in an order a failure can resume: her documents in the patient-files
// bucket (nothing in the database points at them, so deleting the user alone would leave them there), then her rows,
// the connector tokens first so no delete queues a write to her Google Calendar or Notion, then the user.

const BUCKET = 'patient-files';
/** Tables that reference auth.users without cascade; the connector tables cascade with the user. */
const rowsFirst = ['connector_tokens', 'tasks', 'sessions', 'patients', 'settings'];
const keptForGood = ['invoices', 'verifactu_records'];

async function count(admin: SupabaseClient, table: string, owner: string): Promise<number> {
  const { count: rows, error } = await admin.from(table).select('owner', { count: 'exact', head: true }).eq('owner', owner);
  if (error) throw error;
  return rows ?? 0;
}

/** Every object under a folder of the bucket, at any depth. */
export async function documentsIn(admin: SupabaseClient, folder: string): Promise<string[]> {
  const paths: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage.from(BUCKET).list(folder, { limit: 1000, offset });
    if (error) throw error;
    for (const entry of data) {
      // A folder lists with a null id.
      if (entry.id) paths.push(`${folder}/${entry.name}`);
      else paths.push(...(await documentsIn(admin, `${folder}/${entry.name}`)));
    }
    if (data.length < 1000) return paths;
  }
}

/** What the account holds: its rows by table and how many documents. */
export async function accountContents(admin: SupabaseClient, owner: string): Promise<{ rows: Record<string, number>; documents: number }> {
  const tables = [...keptForGood, ...rowsFirst];
  const counts = await Promise.all(tables.map((table) => count(admin, table, owner)));
  return { rows: Object.fromEntries(tables.map((table, i) => [table, counts[i]])), documents: (await documentsIn(admin, owner)).length };
}

/** Deletes the account and everything it holds; refuses one with invoices or VeriFactu records, touching nothing. */
export async function deleteAccount(admin: SupabaseClient, owner: string): Promise<{ documents: number }> {
  for (const table of keptForGood) {
    if (await count(admin, table, owner)) throw new Error(`The account has ${table}: issued invoices and their records are kept (RD 1619/2012), so it is not deleted`);
  }
  const documents = await documentsIn(admin, owner);
  for (let i = 0; i < documents.length; i += 100) {
    const { error } = await admin.storage.from(BUCKET).remove(documents.slice(i, i + 100));
    if (error) throw error;
  }
  const left = await documentsIn(admin, owner);
  if (left.length) throw new Error(`${left.length} documents could not be removed`);
  for (const table of rowsFirst) {
    const { error } = await admin.from(table).delete().eq('owner', owner);
    if (error) throw error;
  }
  const { error } = await admin.auth.admin.deleteUser(owner);
  if (error) throw error;
  return { documents: documents.length };
}
