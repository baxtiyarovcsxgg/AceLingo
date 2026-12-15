# 0023. Dashboard, "My languages" and settings with real data only

- Status: Accepted, amended by [0030](0030-preferences-at-sign-in.md)
- Date: 2026-12-15

## Context

Task 1.21 turns the dashboard and settings shells into working pages. The roadmap requires
real data only and no dead buttons: anything not built yet says "coming soon". ADR 0022 let
users update `learner_languages.status` directly, which allowed an archived language to come
back past the ten-language limit, and there was no way to change the primary language.

## Decision

- **Status and primary through functions.** `set_learner_language_status` (active, paused,
  archived) checks ownership, refuses to archive the primary language, and applies the
  ten-language limit when an archived language returns. `set_primary_language` moves the
  primary flag to another active or paused language in one transaction. The direct `update
(status)` grant from ADR 0022 is revoked; users still update `goals` directly.
- **A `learning` module.** The learner's languages, their levels and the "My languages" screens
  live in `src/modules/learning`. `getLearnableLanguages` moved there from identity; onboarding
  imports it through the module's public API. Level labels are computed on the server, so client
  components never import server-only code.
- **Dashboard.** The page shows the user's active and paused languages with their self-assessed
  level, the daily goal they chose, and their active memberships with roles. Nothing is
  invented: there is no progress bar until lessons record time, and courses stay a "coming
  soon" panel. Organizations are listed but not linked, because their workspaces come later.
- **Settings.** One form saves the display name, interface language, theme, time zone and daily
  goal through RLS-limited updates; the database validates the time zone. A new interface
  language reopens the page in that language. The saved theme is applied on this device at
  once; the header switcher stays a per-device choice.
- **Navigation.** "My languages" and "Settings" are now links; the other planned items keep the
  "Soon" badge.

## Consequences

- pgTAP `011_learner_language_management` covers statuses, the primary rule, the limit on
  restore, other users and unsigned or ineligible callers; `010` now checks that status is not
  writable directly. Playwright covers the dashboard, every language action, settings in two
  languages, and WCAG checks on the new pages in English and Arabic, light and dark.
- Applying the stored theme automatically at sign-in on another device, and opening the app in
  the stored interface language after sign-in, are left for a later task.
