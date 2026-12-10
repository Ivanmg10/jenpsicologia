import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// The panel's one Supabase client. The project URL and its publishable key are read at build time (VITE_*), so a build
// serves exactly one project: Production builds the prod project, Preview builds staging (CLAUDE.md, Run and deploy).
let client: SupabaseClient | null = null;

/** The project this build serves: its API URL and publishable key. */
export function project(): { url: string; key: string } {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!url || !key) throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are not set for this build');
  return { url, key };
}

export function db(): SupabaseClient {
  if (client) return client;
  const { url, key } = project();
  // Implicit flow: a recovery or email-change link opened on another device (laptop asks, phone opens) still works,
  // which a PKCE code tied to the asking browser would not.
  client = createClient(url, key, { auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return client;
}
