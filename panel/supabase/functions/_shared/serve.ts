// Runs a connector handler as a Supabase Edge Function (Deno).

import { supabaseDb } from './db.ts';
import { failure } from './http.ts';
import type { Handler } from './types.ts';

declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

export function serve(name: string, handler: Handler): void {
  const env = (key: string) => Deno.env.get(key);
  const { db, user } = supabaseDb(env);
  Deno.serve(async (req) => {
    try {
      return await handler(req, {
        env,
        db,
        fetch: (input, init) => fetch(input, init),
        now: () => new Date(),
        sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        user,
        background: (work) => EdgeRuntime.waitUntil(work),
      });
    } catch (error) {
      return failure(name, error);
    }
  });
}
