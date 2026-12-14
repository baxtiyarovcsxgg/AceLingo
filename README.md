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

| Command                             | What it does                                                    |
| ----------------------------------- | --------------------------------------------------------------- |
| `pnpm install`                      | Install dependencies                                            |
| `pnpm dev`                          | Start the dev server on http://localhost:3000                   |
| `pnpm build`                        | Production build                                                |
| `pnpm typecheck`                    | TypeScript, strict mode                                         |
| `pnpm lint`                         | ESLint, including architecture boundaries; fails on any warning |
| `pnpm format` / `pnpm format:check` | Prettier                                                        |
| `pnpm test`                         | Unit tests (Vitest)                                             |
| `pnpm check`                        | Everything above except the build                               |
| `pnpm e2e`                          | Playwright end-to-end and accessibility tests                   |
| `pnpm db:start` / `pnpm db:stop`    | Local Supabase in Docker (database, auth, API)                  |
| `pnpm db:reset`                     | Rebuild the local database from `supabase/migrations`           |
| `pnpm db:test`                      | pgTAP tests, including the security invariants                  |
| `pnpm db:lint`                      | plpgsql_check on every database function                        |

## Database

The schema changes only through `supabase/migrations`. Nothing is reachable through the Data API
until its migration grants it, and every table needs RLS, explicit `TO authenticated` policies,
`created_at`/`updated_at` with the shared `private.set_updated_at` trigger, and indexed foreign
keys. `supabase/tests/database/000_security_invariants.test.sql` fails CI otherwise; see
[ADR 0013](docs/adr/0013-database-foundation.md). Signed-out visitors can read only the catalog
tables ([ADR 0014](docs/adr/0014-public-catalogs.md)).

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
