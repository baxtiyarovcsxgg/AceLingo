# 0001. Modular monolith in one Next.js app

- Status: Accepted
- Date: 2026-12-14

## Context

AceLingo serves students, teachers, institutions and platform admins, with AI, exams and
billing arriving in later phases. One developer builds it first. Microservices would add
deployment, network and consistency costs with no benefit at this scale.

## Decision

One Next.js (App Router) application on Supabase, organised by domain module under
`src/modules/<module>`. Each module owns its tables, schemas, services and UI, and exposes a
public `index.ts`. Four layers, enforced by `eslint-plugin-boundaries`
(see `eslint.config.mjs` and `tests/unit/architecture.test.ts`):

| Layer          | Lives in                                                | May not                                                                        |
| -------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Presentation   | `src/app`, `src/components`, `src/modules/*/components` | Reach repositories, domain services of other modules, or the secret-key client |
| Application    | `src/modules/*/actions.ts`, route handlers              | Reach repositories directly                                                    |
| Domain         | `src/modules/*/*.ts`                                    | Import React or Next.js                                                        |
| Infrastructure | `src/modules/*/repo.ts`, `src/lib`, `src/adapters`      | Import modules or the app                                                      |

Modules import other modules only through `index.ts`. The Supabase secret-key client
(`src/lib/supabase/admin.ts`) is importable only from repositories and adapters, and it
imports `server-only`.

## Consequences

- A module can later be extracted if a real scaling reason appears, because its boundary is
  already explicit.
- New files outside the known folders fail lint (`boundaries/no-unknown-files`), so the
  layout cannot drift silently.
