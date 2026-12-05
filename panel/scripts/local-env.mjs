// Points the panel and the admin scripts at the local Supabase stack (npx --yes supabase@3.1.0 start): writes .env.local
// (read by Vite: the project URL and publishable key) and .env.admin.local (read by the admin scripts through
// node --env-file: the URL and the secret key). Both are gitignored; the local keys are the stack's own.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const status = JSON.parse(execFileSync('npx', ['--yes', 'supabase@3.1.0', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const root = new URL('../', import.meta.url);
writeFileSync(new URL('.env.local', root), `VITE_SUPABASE_URL=${status.API_URL}\nVITE_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}\n`);
writeFileSync(new URL('.env.admin.local', root), `SUPABASE_URL=${status.API_URL}\nSUPABASE_SECRET_KEY=${status.SECRET_KEY}\n`, { mode: 0o600 });
console.log(`.env.local and .env.admin.local point at ${status.API_URL}`);
