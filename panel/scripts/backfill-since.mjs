// One-time: gives the patients an older Notion import brought in the day of their Primera sesión, which it kept only as
// a month, so Pacientes sorts them by when they really started (scripts/backfill.ts). Without --yes it only counts what
// it would change, though it may store a renewed Notion token, as a sync does. With --yes it saves through
// connectors_set_since (migration 20261209120000, pushed first), which writes nothing back to Notion. It prints counts
// only, never a name, an id or a date.
// Usage: node --env-file=<admin env file> scripts/backfill-since.mjs <email> [--yes]
// The env file also needs NOTION_CLIENT_ID and NOTION_CLIENT_SECRET if Notion asks to renew her token.
import { adminClient, findUser } from './admin.mjs';
import { backfillSince } from './backfill.ts';

const [email, confirm] = process.argv.slice(2);
if (!email || (confirm && confirm !== '--yes')) throw new Error('Usage: node --env-file=<file> scripts/backfill-since.mjs <email> [--yes]');

const admin = adminClient();
const user = await findUser(admin, email);
if (!user) throw new Error('No account for that email');
const apply = confirm === '--yes';
const c = await backfillSince(admin, user.id, { apply, env: (name) => process.env[name] });
const s = c.skipped;
console.log(`Pacientes: ${c.patients}; con página en Notion: ${c.linked}; con día en Notion: ${c.withNotionDay}`);
console.log(`${apply ? 'Cambiados' : 'Cambiarían'}: ${apply ? c.changed : c.toChange}`);
console.log(
  `Sin cambiar: sin página en Notion ${s.notLinked}, página no encontrada ${s.pageGone}, sin día en Notion ${s.noNotionDay}, ` +
    `ya tienen día ${s.hasDay}, día de Notion en un mes posterior ${s.later}, guardados en el panel mientras tanto ${s.changedMeanwhile}`,
);
if (c.rateLimited) {
  console.log(`Notion ha limitado las peticiones: parado tras leer ${c.read} de ${c.linked} páginas. Vuelve a ejecutarlo más tarde.`);
  process.exitCode = 1;
} else if (!apply) console.log('Nada cambiado: vuelve a ejecutarlo con --yes para guardar los días.');
