// Creates her sign-in in a Supabase project (sign-ups are off, so this is the only way an account appears), or, run
// again, sets that account's password and confirms its email: the same command always ends in the same state.
// Usage: <password source> | node --env-file=<admin env file> scripts/create-user.mjs <email>
// The env file holds SUPABASE_URL and SUPABASE_SECRET_KEY; the password comes on stdin, never as an argument.
import { adminClient, findUser } from './admin.mjs';

const email = process.argv[2];
if (!email) throw new Error('Usage: <password source> | node --env-file=<file> scripts/create-user.mjs <email>');
if (process.stdin.isTTY) throw new Error('Pipe the password in (for example from the password manager); typing it would show it.');
let password = '';
for await (const chunk of process.stdin) password += chunk;
password = password.replace(/\r?\n$/, '');
if (password.length < 8) throw new Error('The password needs at least 8 characters (supabase/config.toml).');

const admin = adminClient();
const existing = await findUser(admin, email);
const { data, error } = existing
  ? await admin.auth.admin.updateUserById(existing.id, { password, email_confirm: true })
  : await admin.auth.admin.createUser({ email: email.trim(), password, email_confirm: true });
if (error) throw error;
console.log(`${existing ? 'Ya existía: contraseña puesta' : 'Creada'}: ${data.user.email} (${data.user.id})`);
