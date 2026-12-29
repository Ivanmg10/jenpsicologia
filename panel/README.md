# Panel de Edén Psicología

Jennifer Márquez's private admin panel at https://edenpsicologia.com/panel: patients, sessions, monthly invoices
(VeriFactu records), income, her to-do list, documents in a patient's file, appointment reminders, and links to Google
Calendar and Notion. Vite + React + TypeScript + Tailwind 4, served under `/panel/` by her site's Vercel project. Her
data, sign-in and sync live in Supabase (EU): `supabase/` holds the config, migrations, Edge Functions and tests, and
`supabase/README.md` the data model.

Patient data is health data (GDPR art. 9): tests, demos and screenshots use invented patients only.

## Browser-only preview

`npm run build:prueba` builds `/prueba/` into `dist/prueba`. The root build includes it on Vercel previews or with
`PRUEBA=1`. It uses invented patients and IndexedDB (`eden-prueba`), with no Supabase, connectors or service worker.
After signing out, any email and password work. “Volver a empezar” clears the preview and keeps the theme.

Blog is available only here. Tiptap saves drafts automatically. Publishing copies the entry to the public preview
in the same browser. Later edits stay private until published again.

## Build and deploy

- The repository root's `npm run build` builds her site into `dist/` and then this panel into `dist/panel/`
  (`npm run build:panel`). Vercel runs it on every push: `main` is production, a pull request gets a preview.
- `projects.json` names the Supabase project each build talks to: Vercel's production build talks to prod
  (`hxzltrdsorbzanjfjpmk`) and moves any other address to https://edenpsicologia.com/panel/; every other build (previews,
  CI, a local build) talks to staging (`ogvwgewmmjgajynnqydc`, fictional data only). These values are public by design;
  row-level security keeps her data private. `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, from the shell or
  `.env.local`, take precedence.
- Routing and headers are the root `vercel.json`: `/panel/*` serves the panel, with `noindex`, no framing and
  `version.json` uncached; the site's own Content-Security-Policy stays off the panel, whose build writes its own into
  `index.html` with the one Supabase origin it talks to (`scripts/csp.ts`). `scripts/csp.test.ts` checks both.
- Each build writes its version into the code and `/panel/version.json`: an open copy that sees a newer one shows "Hay una
  versión nueva · Recargar", and issuing invoices waits for the reload (`src/version.ts`).
- Supabase changes deploy separately, from this folder, with the Supabase CLI:
  - migrations: `npx --yes supabase@3.1.0 db push --remote=<ref> --dry-run`, then again with `--yes`;
  - functions: `npx --yes supabase@3.1.0 functions deploy --remote=<ref> --use-api --yes` (all of them, `verify_jwt` from
    `supabase/config.toml`);
  - auth settings: `config diff --remote=<ref>`, then `config push --remote=<ref> --yes`, with `GOOGLE_CLIENT_ID`,
    `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY` and `SMTP_SENDER_EMAIL` exported (an unset `env()` is pushed as its literal
    text). Staging first, then prod.
  `.env.example` lists every variable; real values live outside the repository.

## Run and test

- `npm ci`, then `npm test` (Vitest over `src`, `scripts` and the functions' logic in `supabase/functions/_shared`) and
  `npx tsc --noEmit`. CI runs both on every pull request, with the site's tests.
- `npm run dev`: the panel at http://localhost:5173/panel/ against staging, or against a local stack:
  `npx --yes supabase@3.1.0 start` (Docker), then `npm run local:env` (writes `.env.local` and `.env.admin.local`).
- `npm run test:db` (local stack running, after `db reset` when a migration changed): pgTAP and the API tests (row-level
  security both ways, append-only invoices, two devices issuing at once, Realtime, the documents bucket).
  `node supabase/tests/connectors/e2e.ts` and `node supabase/tests/reminders/e2e.ts` serve the functions against stub
  Google, Notion and Resend servers.
- `npm run preview`: serves the root `dist/` with the root `vercel.json` the way Vercel matches it (run the root build first).
- Accounts: sign-ups are off. `<password source> | node --env-file=<admin env file> scripts/create-user.mjs <email>`
  creates an account or sets its password (stdin, never an argument); `scripts/seed-staging.mjs <email>` fills an empty
  staging or local account with the fictional practice of `src/store/seed.ts`. `scripts/delete-account.mjs <email>` says
  what an account holds, and with `--yes` deletes its documents in Storage, its rows and its sign-in (`scripts/account.ts`);
  it refuses an account with issued invoices, which are kept for good.
- `node --env-file=<admin env file> scripts/backfill-since.mjs <email> [--yes]`, once per account imported from Notion
  before 2026-12: those imports kept only the month of "Primera sesión", so it reads that one property of each linked
  Notion page with her stored token (`connector_tokens`, through the connectors' own code in `scripts/backfill.ts`) and
  saves the day when it falls in the stored month or earlier, never later, leaving a day already stored. It saves through
  `connectors_set_since` (migration `20261209120000_backfill_since.sql`, so push it first), which, like the connectors'
  own writes, queues nothing back to Notion, where the days came from. Without `--yes` it only counts, though it may
  store a renewed Notion token, as a sync does. On a 429 it waits Notion's Retry-After (30 s at most) and tries once more;
  a second one stops it, saying how many pages it read. It prints counts, never names, ids or dates. The env file also
  needs `NOTION_CLIENT_ID` and `NOTION_CLIENT_SECRET` if Notion asks to renew her token.

## Rules the code keeps

- Invoices are legal documents (RD 1619/2012). A number never repeats or skips within its series, and every issue path
  moves the series with `advanceSeries` (`src/domain/numbering.ts`); once a series has an invoice nothing else
  moves it (`keep_issued_series` on the server, `keepIssuedSeries` on the panel's copy), so Ajustes locks Siguiente. Rectificativas take their own series
  (art. 6.1.a) and their PDF names the invoice they correct and why (art. 15). Every invoice prints her NIF, her address
  and the recipient's NIF and address (art. 6.1.d, e); someone without a Spanish DNI or NIE is identified by a passport
  or another document with its country, which the invoice names and their record carries in IDOtro (`idDocument.ts`): the template cannot hide them and a month or clinic invoice does
  not issue without them. An invoice is dated the day it is issued (art. 11.1; its VeriFactu record the same day): a
  month closes on its last day, Madrid time, or earlier once every session in it has happened and she confirms that
  it bills only those, a later one going in a second invoice (art. 11 and 13.2: `closeOpensOn`, `earlyCloseBlock`, `billing.ts`; the clinic's invoice still waits for the last day), and the store refuses an invoice dated any
  other day. Every invoice prints the
  month it bills ("Servicios prestados en noviembre de 2026", art. 6.1.i) and each line's unit price ("7 × 42,00 €", art. 6.1.f; a
  modality line per price), and its record carries FechaOperacion when issued on another day: that month's last day, or its last session's day
  when the month closed early (`registro.ts`). VeriFactu mode `registro`, the
  default, chains every record and prints no tax QR; only `production` prints one.
- Her monthly clinic invoice (Ajustes > Clínica, `src/domain/clinic.ts`) carries the IRPF retention the clinic
  withholds: `totalCents` and VeriFactu's ImporteTotal stay the total before it (AEAT, "Aclaraciones a dudas de los
  desarrolladores" v1.3, section 20), and the PDF prints RETENCIÓN and "Total a pagar". To a business it is due before
  the 16th of the next month (art. 11.1 and 13.2), which Hoy shows; percentages are integer cents, halves away from zero,
  the rule the table's `amounts_add_up` check applies.
- A function in `private` that runs on another role's insert (a trigger, a check) is `security definer`: the service role
  (the staging seed) and the panel's role cannot reach that schema, and the failure shows only on a fresh connection.
