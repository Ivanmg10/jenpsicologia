// Fills one account with the fictional practice panel/src/store/seed.ts builds around today (staging, previews and local
// development; never her account): patients, sessions, her tasks, settings, and the invoice history with its VeriFactu chain.
// Usage: node --env-file=<admin env file> scripts/seed-staging.mjs <email>   (create the account first: create-user.mjs)
// It refuses an account that already has patients or invoices, so it never writes over anything.
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import { adminClient, findUser } from './admin.mjs';

const email = process.argv[2];
if (!email) throw new Error('Usage: node --env-file=<file> scripts/seed-staging.mjs <email>');
const load = async (path) => (await runnerImport(fileURLToPath(new URL(path, import.meta.url)), { configFile: false, logLevel: 'error' })).module;
const { seed } = await load('../src/store/seed.ts');
const { registerInvoices } = await load('../src/domain/verifactu/index.ts');

const admin = adminClient();
const user = await findUser(admin, email);
if (!user) throw new Error(`No account for ${email}: create it with scripts/create-user.mjs`);
const owner = user.id;
for (const table of ['patients', 'invoices']) {
  const { count, error } = await admin.from(table).select('owner', { count: 'exact', head: true }).eq('owner', owner);
  if (error) throw error;
  if (count) throw new Error(`${email} already has ${table}: seed an empty account`);
}

const now = new Date();
const practice = seed(now);
const { invoices, state } = await registerInvoices(practice.verifactu, practice.invoices, practice.settings, now);
const rows = (list) => list.map((item) => ({ owner, id: item.id, data: item }));
const steps = [
  ['patients', admin.from('patients').upsert(rows(practice.patients), { onConflict: 'owner,id' })],
  ['sessions', admin.from('sessions').upsert(rows(practice.sessions), { onConflict: 'owner,id' })],
  ['tasks', admin.from('tasks').upsert(rows(practice.tasks), { onConflict: 'owner,id' })],
  ['settings', admin.from('settings').upsert({ owner, data: practice.settings }, { onConflict: 'owner' })],
];
for (const [name, step] of steps) {
  const { error } = await step;
  if (error) throw new Error(`${name}: ${error.message}`);
}
// The service role writes the history directly, in issue order; the panel itself only ever issues through issue_invoices.
const invoiceRows = invoices.map((invoice) => ({ owner, number: invoice.number, series: invoice.series, year: invoice.year, sequence: invoice.sequence, data: invoice }));
const recordRows = state.records.map((record, index) => ({ owner, seq: index + 1, invoice_number: record.IDFactura.NumSerieFactura, kind: record.tipo, hash: record.Huella, data: record }));
for (const [table, list] of [['invoices', invoiceRows], ['verifactu_records', recordRows]]) {
  for (let from = 0; from < list.length; from += 500) {
    const { error } = await admin.from(table).insert(list.slice(from, from + 500));
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}
console.log(`${email}: ${practice.patients.length} pacientes, ${practice.sessions.length} sesiones, ${invoices.length} facturas`);
