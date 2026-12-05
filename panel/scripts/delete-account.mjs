// Deletes an account and everything it holds: her documents in Storage, her rows and her sign-in (scripts/account.ts).
// An account with issued invoices is refused, they are kept for good. Without --yes it only says what it would delete.
// Usage: node --env-file=<admin env file> scripts/delete-account.mjs <email> [--yes]
import { accountContents, deleteAccount } from './account.ts';
import { adminClient, findUser } from './admin.mjs';

const [email, confirm] = process.argv.slice(2);
if (!email || (confirm && confirm !== '--yes')) throw new Error('Usage: node --env-file=<file> scripts/delete-account.mjs <email> [--yes]');

const admin = adminClient();
const user = await findUser(admin, email);
if (!user) throw new Error(`No account for ${email}`);
const { rows, documents } = await accountContents(admin, user.id);
console.log(`${user.email} (${user.id}): documentos ${documents}; filas: ${Object.entries(rows).map(([table, n]) => `${table} ${n}`).join(', ')}`);
if (confirm !== '--yes') {
  console.log('Nada borrado: vuelve a ejecutarlo con --yes para borrar la cuenta.');
} else {
  const removed = await deleteAccount(admin, user.id);
  console.log(`Borrada: ${user.email} (documentos borrados: ${removed.documents})`);
}
