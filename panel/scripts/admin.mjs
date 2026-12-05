// Shared by the admin scripts: a Supabase client with the project's secret key, and finding an account by email.
// The key comes from an env file passed with node --env-file=<file> (never a command-line argument).
import { createClient } from '@supabase/supabase-js';

export function adminClient() {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY must come from the env file (node --env-file=<file>)');
  console.log(`Proyecto: ${new URL(url).host}`);
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** The account with this email, or null; reads every page of users. */
export async function findUser(admin, email) {
  const wanted = email.trim().toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (user) return user;
    if (data.users.length < 1000) return null;
  }
}
