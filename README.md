# AceLingo

AceLingo is a language-learning SaaS platform for students, teachers and language schools.

This repository is a modular monolith: one Next.js (App Router) app on Supabase. Architecture
decisions are in [`docs/adr`](docs/adr/README.md).

## Requirements

- Node.js 22 or newer (`.nvmrc`)
- pnpm 10 (`corepack enable`)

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

## Layout

```
docs/adr/            architecture decision records
src/app/             routes and layouts (presentation)
src/components/      shared UI: ui/, layout/, patterns/
src/modules/<name>/  one folder per domain module; other code imports only its index.ts
src/lib/             shared infrastructure (Supabase clients, env, errors)
src/adapters/        payment, AI and email provider adapters
tests/unit/          Vitest
```

Layer rules are enforced by `eslint.config.mjs` and specified by
`tests/unit/architecture.test.ts`.
