<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## AceLingo project rules

- Read `docs/adr/` before changing architecture; add a new ADR instead of editing an accepted one.
- Respect the layer rules in `eslint.config.mjs`; `tests/unit/architecture.test.ts` is their spec.
- No hardcoded interface text once i18n lands (task 1.6); use the message catalogs.
- Postgres RLS is the final authority on access; never rely on frontend role checks.
- Run `pnpm check && pnpm build` before opening a pull request.
