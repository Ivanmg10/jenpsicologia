# Edge Functions (Google Calendar, Notion, email reminders)

Supabase Edge Functions (Deno). Tokens live only in `connector_tokens`, which only these functions read. The queue,
links and triggers are in `supabase/migrations/20261125000000_connectors.sql`, the reminders' cron in
`20261130140000_reminders.sql`; the data model in `supabase/README.md`.
Logic sits in `_shared/` (no Deno APIs, unit-tested by `npm test`); each `<name>/index.ts` only serves a handler.

| Function | Caller | Does |
|---|---|---|
| `google-connect` | panel | Consent URL (scopes `calendar.events.owned`, `calendar.calendarlist.readonly`), state signed, bound to her and its nonce stored (`oauth_states`) |
| `google-callback` | her browser, from Google | Exchanges the code, stores the tokens, back to `/panel/ajustes/conexiones/calendario?google=…` |
| `google-calendars` | panel | Calendars she owns, for the picker |
| `calendar-inbox` | panel | Timed events in a window that no session owns, those she hid flagged `hidden`, for Registrar and Enlazar in Hoy and Sesiones |
| `calendar-drain` | database | Creates, moves and deletes each queued session's event (title by her Nombre / Iniciales setting); an event she made herself and linked (Registrar, Enlazar) only gets the panel's mark, never renamed, moved or deleted, and loses just the mark when its session goes. A patient change resyncs only sessions that have an event |
| `google-disconnect` | panel | Revokes the grant, forgets the connection |
| `notion-connect` | panel | Consent URL (she picks the pages to share at Notion) |
| `notion-callback` | her browser, from Notion | Exchanges the code, stores the tokens, back to `/panel/ajustes/conexiones/notion?notion=…` |
| `notion-databases` | panel | The databases she shared, with columns and options |
| `notion-import` | panel | One-time import through her mapping; re-runs link, never double. A row paid with a Pagado option none of her methods (`settings.paymentMethods`) maps is listed for review with the option, to add in Ajustes > Cobros |
| `notion-drain` | database | Panel → Notion: creates or updates each queued record's page (a payment her Pagado has no option for goes in under her method's name, a new option of a select column), trashes it on delete and while the patient is archived. A page it creates carries the record's id in a text column "ID del panel" (added to her database when missing; she may hide it), which it looks up before creating, so a lost answer never doubles a page |
| `notion-disconnect` | panel | Revokes the token, forgets the connection |
| `reminder-drain` | database (pg_cron, every 15 minutes while an account has `settings.reminders.emailAuto` on) | Emails each upcoming session's reminder (not an informe, with a time, starting within her `windowHours`, not reminded yet) through Resend: to the patient, or for a minor only to the tutor's `email` with her minors' template; replies go to her invoice email (`fiscal.email`). Then sets `remindedAt` and `reminderChannel: 'email'` (`reminders_mark_sent`), so it never sends twice; a failed send is tried on the next run, a rate limit stops the run. The `Idempotency-Key` is the message's hash, so Resend sends a repeat within 24 hours once. Without `RESEND_API_KEY` and a sender it sends nothing and answers `{"status":"not_configured"}` |

The database wakes a drain with `pg_net` right after a change commits and once a minute with `pg_cron` while work is
due (retries after an outage). Drains accept only a secret key on `apikey`; callbacks only a valid state, once (its nonce is taken back from `oauth_states`, so a replayed or copied consent link connects nothing); the rest only
her session. `supabase/config.toml` turns the platform JWT check off for those five (the callbacks and the three drains).

## Secrets

Set per project with `npx supabase@3.1.0 secrets set --env-file <file>` (never on a command line, never committed).

- `GOOGLE_CLIENT_ID`: the Google Cloud OAuth client (web application) id.
- `GOOGLE_CLIENT_SECRET`: that client's secret.
- `NOTION_CLIENT_ID`: the Notion public integration's OAuth client id.
- `NOTION_CLIENT_SECRET`: that integration's OAuth client secret.
- `OAUTH_STATE_SECRET`: 32 or more random characters that sign the OAuth state (`openssl rand -base64 48`); changing it voids consents in progress.
- `PANEL_URL`: the panel's base URL with `/panel` (`https://edenpsicologia.com/panel`); the return address and the one origin allowed to call.

Email reminders (`reminder-drain`; off until set):

- `RESEND_API_KEY`: the Resend API key (the same key as the auth SMTP password). Resend Free: 3,000 emails a month,
  100 a day (https://resend.com/pricing, read 2026-11-30).
- `REMINDER_FROM`: the From of reminders on the domain verified in Resend, with a name (`Jennifer Márquez <citas@edenpsicologia.com>`);
  unset, `SMTP_SENDER_EMAIL` is used.

Local runs only (never in a deployed project):

- `CONNECTORS_PUBLIC_URL`: the browser-facing functions URL when `SUPABASE_URL` is internal (`http://127.0.0.1:<port>/functions/v1`).
- `CONNECTORS_PROVIDER_URL`: points Google, Notion and Resend at the stub server of `supabase/tests/connectors/`.

Vault, once per database (SQL editor), so the database can wake the drains:

- `select vault.create_secret('https://<ref>.supabase.co/functions/v1', 'eden_functions_url');`
- `select vault.create_secret('<the project secret key>', 'eden_drain_key');`

Without them changes stay queued (the panel shows them pending) until they are set.

## Provider apps

- Google Cloud: OAuth client "Web application", authorised redirect URI `https://<ref>.supabase.co/functions/v1/google-callback`,
  Calendar API enabled, the two scopes above on the consent screen, publishing status "In production" (unverified is
  fine for her one account; she passes Google's warning once). In "Testing", Google expires the refresh token after
  7 days and she would have to reconnect weekly (https://developers.google.com/identity/protocols/oauth2#expiration).
- Notion: public integration (unlisted), redirect URI `https://<ref>.supabase.co/functions/v1/notion-callback`, capabilities
  read, update and insert content; no user information needed.

## Verify

- `npm test`: unit tests of `_shared/` against responses recorded in the providers' documented shapes.
- `npx -y deno@2.9.6 check --no-lock --node-modules-dir=none supabase/functions/*/index.ts`: types as Deno sees them
  (`--no-lock` leaves no `deno.lock` at the repository root).
- The panel against the stubs: serve the functions (`npx --yes supabase@3.1.0 functions serve --env-file <file>`) with an env
  file outside the repository setting the secrets above, `PANEL_URL=http://localhost:5173/panel`,
  `CONNECTORS_PUBLIC_URL=http://127.0.0.1:54321/functions/v1` and `CONNECTORS_PROVIDER_URL` at a running `startStub()`
  (`supabase/tests/connectors/stub.ts`) on the Docker network's gateway, add the two Vault secrets with
  `http://kong:8000/functions/v1`, then `npm run dev`.
- `npm run test:db` (local stack, after `db reset`): the queue, triggers and access rules on the core schema
  (`supabase/tests/database/connectors.test.sql`).
- `node supabase/tests/connectors/e2e.ts`: the functions served on a local stack against stub providers, end to end; it
  removes its throwaway user and Vault secrets when done.
- `node supabase/tests/reminders/e2e.ts`: `reminder-drain` against the stub Resend, woken as the cron wakes it: a session
  30 hours ahead gets one email and its mark, one 60 hours ahead or already reminded none, a minor's goes to the tutor,
  an account with the automatic email off gets none, and a failed send goes on the next run.
