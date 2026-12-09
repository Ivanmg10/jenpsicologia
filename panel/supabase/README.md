# Data model (contract for the build lanes)

Supabase Free, EU region. Two projects: `prod` (Jennifer) and `staging` (tests, previews). Local development and
tests use `npx supabase@3.1.0 start` (Docker). Every table has `owner uuid not null default auth.uid()` and RLS
`owner = auth.uid()`; public sign-ups are off, so the only owner is her account.

Domain objects keep their TypeScript shape (`panel/src/domain/types.ts`) in a `data jsonb` column; the columns
beside it exist for keys, ordering, uniqueness and triggers.

| Table | Columns besides owner and data | Client may | Notes |
|---|---|---|---|
| `patients` | `id text` (pk with owner), `updated_at` | select, insert, update, delete | delete refused by a trigger when an invoice names the patient; deleting one deletes their sessions |
| `sessions` | `id text` (pk with owner), `patient_id text` and `date date` (copied from data by a trigger), `updated_at` | select, insert, update, delete | |
| `tasks` | `id text` (pk with owner), `updated_at` | select, insert, update, delete | her own to-do list (Hoy > Mis tareas, `20261130120000_tasks.sql`); never sent to Notion or Google; in the Realtime publication |
| `settings` | `owner pk`, `verifactu_mode text` (null: the panel's default), `updated_at` | select, insert, update `verifactu_mode` | one row; written through `save_settings(patch)`, which merges top-level keys; a series with issued invoices stands at its latest one whatever a write says (trigger `keep_issued_series`), so only `issue_invoices` moves it |
| `invoices` | `number text` (pk with owner), `series text` (general, clinic, rectification), `year int`, `sequence int`, `issued_at`, `position` (issue order) | select | insert only through `issue_invoices` or `restore_invoices`; never updated or deleted, by any role; unique (owner, number): the printed number is VeriFactu's NumSerieFactura, so no two series may print the same one; check `amounts_add_up` (`20261128130000_invoice_amounts.sql`, a missing amount failing it since `20261128150000_invoice_amounts_missing_keys.sql`): each line is quantity × unit, the total their sum, a retention its rate (two decimals at most, under 100) of the total rounded to the cent |
| `verifactu_records` | `seq bigint` (pk with owner), `invoice_number text`, `kind text` (alta or anulacion), `hash text`, `created_at`; data is the AEAT record | select | as invoices |
| `connector_tokens` | `provider text` (google, notion), `access_token`, `refresh_token`, `expires_at`, `account`, `config` (Notion mapping), `broken_at`, `connected_at`, `updated_at` | nothing | service role only (Edge Functions); the panel reads `connector_status()` |
| `oauth_states` | `nonce text` (pk), `provider`, `expires_at` | nothing | consents in progress: `google-connect` and `notion-connect` store the state's nonce, the callback takes it back once; expired ones go with the minute tick |
| `external_links` | `provider`, `entity` (patient, session), `entity_id`, `external_id`, `meta` (hashes of what was written), `updated_at` | select | written by Edge Functions; unique (owner, provider, entity, entity_id) and (owner, provider, entity, external_id) |
| `sync_queue` | `id bigint`, `provider`, `entity`, `entity_id`, `op` (upsert, delete), `attempts`, `last_error`, `created_at`, `next_at`, `claimed_at`, `done_at` | select | filled by triggers on patients, sessions and settings; drained by Edge Functions |
| `calendar_hidden` | `event_id`, `hidden_at` | select, insert, delete | calendar events she marked "No es sesión" (listed only under "Ver ocultos") |

Documents (`20261130130000_patient_files.sql`): Storage bucket `patient-files`, private, 10 MB a file, PDF, JPEG, PNG,
HEIC/HEIF and WEBP only. An object is `<owner>/<patient id>/<uuid>-<safe name>`; the policies on `storage.objects` let
an account select, insert, update and delete only objects whose first folder is its own `auth.uid()`, and downloads are
signed URLs of 60 seconds (`panel/src/store/files.ts`). Deleting a patient removes their folder once the delete has
reached the server, and so does restoring a copy that leaves a patient out; archiving keeps it. A removal storage refuses
for good stays listed on her screen ("Reintentar") until it goes through. Supabase Free: 1 GB of files, 5 GB egress a month, 50 MB a file at most
(https://supabase.com/pricing, read 2026-11-30).

`issue_invoices(expected_last jsonb, expected_hash text, invoices jsonb, records jsonb)`, security definer: takes a
per-owner advisory lock, checks that the stored last number of every series the run uses and the last record hash equal
the expected ones (`expected_last` names each series the run uses, `{"general": last, "clinic": last, "rectification":
last}`, each `{year, sequence}` or null; else raises `conflict`, SQLSTATE `PT409`, HTTP 409), checks each new number
continues its own series without gaps, that a clinic or rectification run has that series stored, and that the records
continue the chain with an alta for every invoice (else `23514`), inserts all rows and advances each series in
`settings`, in one transaction. It holds the settings row from its first read, so a `save_settings` from another device
waits for it and is never written over. Returns the inserted invoices. The client builds the run and the settings it expects
afterwards with `advanceSeries` (`panel/src/domain/numbering.ts`), the same rule: general invoices move `numbering`,
clinic ones `clinic.numbering`, rectificativas `rectificationNumbering`.
`restore_invoices(invoices jsonb, records jsonb)` does the same for a downloaded copy, only into an account with no
invoices or records (else `PT409`).

## What the jsonb carries (domain/types.ts)

- `settings.data`: `clinic` (Ajustes > Clínica, `readClinic` in `panel/src/domain/clinic.ts`): whom her monthly clinic
  invoice goes to, its `lines` (each a fixed unit amount or a percentage of a price; an empty price is null until she
  sets it), `retentionPercent` and `numbering` (null shares the general series); a clinic saved before lines existed
  reads as her template's lines and 15%. `clinicSkipped`: months she said had no clinic invoice. Besides her fiscal data and `numbering`, `rectificationNumbering` (her rectificativas' own
  series, RD 1619/2012 art. 6.1.a; stored from the start, since `issue_invoices` moves only a stored series: the
  new-account defaults and the seed hold it as her general format with the prefix R, `rectificationFor()`, and the
  first-sign-in wizard sets it to her format before her first invoice), `template` (her invoice design, Ajustes > Plantilla), `logos`
  (logos she uploaded, data URLs keyed by the name a template uses), `paymentMethods` and `origins` (her
  lists, absent until she edits them, then the built-ins), and `billedOutsideUntil` (the last month she invoiced in her
  previous system, set in Bienvenida and Ajustes > Facturación: `issue_invoices` refuses an invoice for it or an earlier
  month, and the panel offers none). `reminders` (Ajustes > Recordatorios, `remindersOf` in
  `panel/src/domain/reminders.ts` fills the defaults): `template` with {nombre} {dia} {hora} {modalidad}, `windowHours`
  (24, 48 or 72) and `emailAuto` (the email sender reminds by itself); absent until she saves the section, when the
  email sender treats it as off.
- `patients.data`: `status` is `active`, `followUp` (Seguimiento, still a current patient) or `ended`; the Notion
  mapping's `statusValues` names which of her Estado options stands for each, and a status no option stands for is not
  written to Notion.
- `tasks.data`: `{ id, text, done, due?, createdAt }` (`Task`); one due today or earlier and not done shows in Por hacer.
- `sessions.data`: `remindedAt` (ISO timestamp) and `reminderChannel` (`whatsapp` from Hoy, `email` from the email
  sender) once she was reminded of it; the panel drops both when the session moves to another day or time.
- `sessions.data`: `billedOutside: true` on a session the Notion import brought from a month she had invoiced outside
  the panel; the panel never invoices it. `kind: 'report'` marks an informe she wrote for the patient (absent: a
  session): no time, done from creation, billed as its own line on the patient's month invoice at its price (her
  template's informe concept; `settings.data.prices.report`, optional, prefills the price), never a calendar event, and
  written to Notion with Tipo "Informe". `noShowBillable` charges a no-show (Cerrar el mes or the session sheet);
  switched off, it drops the payment.
- `invoices.data`: `totalCents` is the invoice's importe total, its lines' sum before any retention (VeriFactu
  ImporteTotal: the AEAT developer FAQ, section 20, leaves IRPF retentions out of the record); `retention` ({percent,
  amountCents}) is the IRPF the clinic withholds, and what it pays is the total less it; a clinic line keeps `clinicLine`
  (the line's id), its quantity and its unit amount. The `template` it was issued with (a later design change never alters it), and on a
  rectificativa `corrects` plus `rectification` (`type` R1 for the amount or R4 for any other data, `reason` in her words, and `corrected`: the
  number, date, base and tax of the invoice it replaces, which may predate the VeriFactu chain).
- VeriFactu mode (`VerifactuState.mode`, in `settings.verifactu_mode` beside the data, null until set) is `registro` by
  default: it generates and chains every record from her first invoice and sends nothing. Its invoices carry
  `verifactu.status: 'recorded'` and no `qrUrl`, and no PDF prints a tax QR until sending is active (`production`).

Email reminders (`20261130140000_reminders.sql`): `settings.data.reminders` (`template`, `templateMinor`,
`windowHours`, `emailAuto`; absent until she saves Ajustes > Recordatorios, which reads as off) and, on a session,
`remindedAt` and `reminderChannel` (`whatsapp` or `email`; moving the session clears them). pg_cron job
`eden-reminders` (every 15 minutes) runs `reminders_wake()`, which calls `reminder-drain` only while some account has
`emailAuto` on; the function marks a session with `reminders_mark_sent(owner, session, at)` (service role), which marks
only a session not yet reminded and queues no connector sync.

pg_net: Supabase itself grants the `net` schema, its queue and response tables and `http_post` to anon and authenticated
(as supabase_admin, so no migration can revoke them); the Data API never serves `net`, and only the two wake-ups,
security definer and run by the service role or pg_cron, call it (`tests/database/pg_net.test.sql`).

Connectors (`20261125000000_connectors.sql`, `supabase/functions/README.md`): writes the connectors make themselves
set `eden.connector_write` so they queue nothing back; the Notion import goes through `connectors_import(...)` and expects
the columns above on `patients` and `sessions`. The one-time `scripts/backfill-since.mjs` saves a patient's Notion day
the same way, through `connectors_set_since(owner, id, since, updated_at)` (`20261209120000_backfill_since.sql`, service
role), only over the record as it read it.

Ownership: the backend lane owns the core migration (all tables but the connector ones, `issue_invoices`, RLS,
Realtime); the connectors lane owns a later migration for `connector_tokens`, `external_links`, `sync_queue`
and their triggers, plus `supabase/functions/`.
