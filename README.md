# AceLingo

AceLingo is a language-learning SaaS platform for students, teachers and language schools.

This repository is a modular monolith: one Next.js (App Router) app on Supabase. Architecture
decisions are in [`docs/adr`](docs/adr/README.md).

## Requirements

- Node.js 22 or newer (`.nvmrc`)
- pnpm 10 (`corepack enable`)

## Setup

```sh
cp .env.example .env.local   # then fill in the values
pnpm install
pnpm dev
```

`pnpm dev` and `pnpm build` stop with a list of missing or malformed variables until
`.env.local` is complete. The contract lives in `src/lib/env/schema.ts`; server code reads
`serverEnv` from `@/lib/env/server`, client code reads `publicEnv` from `@/lib/env/public`.

## Commands

| Command                             | What it does                                                           |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `pnpm install`                      | Install dependencies                                                   |
| `pnpm dev`                          | Start the dev server on http://localhost:3000                          |
| `pnpm build`                        | Production build                                                       |
| `pnpm typecheck`                    | TypeScript, strict mode                                                |
| `pnpm lint`                         | ESLint, including architecture boundaries; fails on any warning        |
| `pnpm format` / `pnpm format:check` | Prettier                                                               |
| `pnpm test`                         | Unit tests (Vitest)                                                    |
| `pnpm check`                        | Everything above except the build                                      |
| `pnpm e2e`                          | Playwright end-to-end and accessibility tests                          |
| `pnpm db:start` / `pnpm db:stop`    | Local Supabase in Docker (database, auth, API)                         |
| `pnpm db:reset`                     | Rebuild the local database from `supabase/migrations`                  |
| `pnpm db:test`                      | pgTAP tests, including the security invariants                         |
| `pnpm db:lint`                      | plpgsql_check on every database function                               |
| `pnpm test:integration`             | The purge worker and tidy job against the local stack (ADR 0028, 0029) |

## Database

The schema changes only through `supabase/migrations`. Nothing is reachable through the Data API
until its migration grants it, and every table needs RLS, explicit `TO authenticated` policies,
`created_at`/`updated_at` with the shared `private.set_updated_at` trigger, and indexed foreign
keys. `supabase/tests/database/000_security_invariants.test.sql` fails CI otherwise; see
[ADR 0013](docs/adr/0013-database-foundation.md). Signed-out visitors can read only the catalog
tables ([ADR 0014](docs/adr/0014-public-catalogs.md)).

## Local Supabase and end-to-end tests

`pnpm db:start` runs Postgres, Auth, the API and Mailpit (the local inbox, http://127.0.0.1:54324)
in Docker. `supabase/seed.sql` marks the database as `local` and adds a **placeholder** age rule
for Uzbekistan, so sign-up works locally; it is not legal advice and production refuses it.
For `pnpm build` and `pnpm e2e`, point the app at the local stack (values from
`pnpm exec supabase status -o env`):

```sh
APP_ENV=development NEXT_PUBLIC_APP_URL=http://localhost:3100 \
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY> \
NEXT_PUBLIC_AUTH_PROVIDERS=google E2E_SUPABASE_SECRET_KEY=<SECRET_KEY> \
pnpm build && pnpm e2e
```

`pnpm test:integration` needs the same values exported as `supabase status -o env` names them
(`eval "$(pnpm exec supabase status -o env)"`, then export `API_URL`, `DB_URL`, `SECRET_KEY`,
`STORAGE_S3_URL`, `S3_PROTOCOL_*`) and `psql`.

`E2E_SUPABASE_SECRET_KEY` is the local stack's secret key. Only the test fixtures use it, to
create accounts the way Google sign-in does; the app never reads it. Locally, Google sign-in
stops at Google's consent page unless `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and
`SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` name a Google OAuth client of your own
([ADR 0017](docs/adr/0017-google-sign-in.md)).

### Hosted Supabase settings (staging and production)

Migrations cover the database. Also set, in the Supabase dashboard
([ADR 0015](docs/adr/0015-email-auth-and-registration-gate.md)):

- Authentication > Hooks: "Before user created" → Postgres function `private.before_user_created`.
- Authentication > Emails: the "Confirm signup" template from `supabase/templates/confirmation.html`
  and the "Reset password" template from `supabase/templates/recovery.html`
  ([ADR 0016](docs/adr/0016-password-reset.md)).
- Authentication > Providers > Email: "Confirm email" on, "Secure password change" on, minimum
  password length 10.
- Authentication > URL configuration: site URL and redirect allow-list for the app's domains.
- Authentication > Sign In / Providers > Google: on, with the Google Cloud OAuth client ID and
  secret; in Google Cloud, the authorized redirect URI is the project's
  `https://<ref>.supabase.co/auth/v1/callback`. Then set `NEXT_PUBLIC_AUTH_PROVIDERS=google` in
  Vercel for that environment ([ADR 0017](docs/adr/0017-google-sign-in.md)).
- Authentication > Multi-Factor: TOTP (app authenticator) enrolment and verification on
  ([ADR 0018](docs/adr/0018-totp-mfa.md)).
- Staging only: `insert into private.deployment (environment) values ('staging');` and placeholder
  `age_rules`. Production gets reviewed `age_rules` rows only.

## Layout

```
docs/adr/            architecture decision records
supabase/            local config, migrations, pgTAP tests
src/app/             routes and layouts (presentation)
src/components/      shared UI: ui/, layout/, patterns/
src/modules/<name>/  one folder per domain module; other code imports only its index.ts
src/lib/             shared infrastructure (Supabase clients, env, errors)
src/adapters/        payment, AI and email provider adapters
tests/unit/          Vitest
tests/e2e/           Playwright
```

Layer rules are enforced by `eslint.config.mjs` and specified by
`tests/unit/architecture.test.ts`.
