# 0014. Catalog tables are readable by signed-out visitors

- Status: Accepted
- Date: 2026-12-14
- Amends: [0013](0013-database-foundation.md)

## Context

ADR 0013 gave `anon` no table access. The architecture's access table (section 6) lets everyone,
including signed-out visitors, read the catalogs: interface locales, learning languages and
proficiency frameworks and levels. The sign-up and marketing pages need them before an account
exists, and they hold no personal data.

## Decision

- `ui_locales`, `languages`, `proficiency_frameworks`, `proficiency_levels`,
  `language_frameworks` and `language_level_coverage` grant `SELECT` to `anon` and
  `authenticated`, with one `FOR SELECT ... TO anon, authenticated USING (true)` policy each.
  Nobody writes them through the API; they change only through migrations (and, from Phase 2,
  through content-admin functions).
- The security invariants keep an `anon_readable` allow-list of exactly these tables. `anon`
  may hold only `SELECT`, only on those tables, and only through `FOR SELECT` policies. Any other
  `anon` grant or policy still fails CI.
- Catalogs use natural text keys (`'ja'`, `'jlpt'`). Level codes are stable identifiers
  (`N3`, `TOPIK_4`, `HSK_5`, `BEGINNER`); their display names come from the message catalogs.
- CEFR bands for JLPT, TOPIK, HSK and AceLingo levels are seeded as `approximate`. The interface
  says "about B1" and never presents them as an official equivalence.
- `ui_locales` mirrors `src/modules/i18n/locales.ts`; a unit test fails when they differ.
