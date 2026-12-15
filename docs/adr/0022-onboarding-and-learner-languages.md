# 0022. Onboarding flow, learner languages and level history

- Status: Accepted; language status updates amended by [0023](0023-dashboard-and-settings.md)
- Date: 2026-12-15

## Context

Task 1.19 adds the onboarding flow (locale, intent, profile, role-specific step) and the
learner's languages. The roadmap requires that each path reaches its dashboard and resumes
after a closed browser. Architecture R6 and S3 ask for an append-only level history that
survives ordinary deletion.

## Decision

- **The step lives in the database.** `account_state.onboarding_step` (locale, intent,
  profile, role_setup, completed) and `onboarding_intent` (learn, teach, school) change only
  through definer functions. `set_onboarding_step` allows going back to any earlier step and
  forward by one step when its prerequisites hold. Completing requires the result of the
  role-specific step: an active language (learn), the personal organization (teach), or an
  organization the user administers (school). A finished onboarding stays finished. A closed
  browser or another device resumes at the stored step.
- **One route.** `/[locale]/onboarding` renders the stored step; it is outside the app shell.
  The account gate sends eligible accounts there until the step is `completed`, and the
  onboarding page sends finished or not-yet-eligible accounts to the dashboard, where the gate
  decides. The locale step stores `user_settings.ui_locale` and continues in that language.
- **Learner languages.** `learner_languages` keeps the current framework and levels with
  composite foreign keys, so a level always belongs to the language's framework. Rows are added
  only by `add_learner_language` (a learnable language, its default or another supported
  framework, at most 10 active, the first one primary; re-adding reactivates the same row so the
  history continues). Users may update only `goals` and `status`; the primary language cannot be
  archived. Nobody but the purge role deletes a row (S3).
- **Level history (R6).** `learner_level_events` is append-only. Self-assessed levels are
  written by `add_learner_language` and `set_self_level`, which also update the current value
  in the same transaction. Teachers read a student's languages and history through
  `can_teach_student` (ADR 0021), so access ends with the classroom or the membership.
- **Organizations module screens.** The school form and the personal-space button live in the
  organizations module and call `create_organization` and `ensure_personal_organization`; the
  onboarding flow passes them its finish action. The slug is suggested from the name.
- **Deviation from the design.** The design lets owners insert learner languages directly; we
  insert only through the function, which enforces the catalog rules and the limit in one place.
- **Fix to task 1.16.** The personal organization's slug now uses the whole user id; 16 hex
  digits could collide.

## Consequences

- pgTAP `010_onboarding` covers step order, prerequisites, the three paths, the catalog rules,
  append-only history, and teacher access before and after revocation. Playwright covers the
  three paths, Russian mid-flow, resuming in a new browser, going back, and WCAG checks on
  every step.
- Placement tests (Phase 2) add `placement` events; teacher assessments add `teacher_assessed`
  events with `source_org_id` in a later task.
