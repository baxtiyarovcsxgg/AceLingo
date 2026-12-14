# 0004. Interface language and learning language are independent

- Status: Accepted
- Date: 2026-12-14

## Decision

The interface locale is a user setting (`user_settings`). Learning languages are data in the
`languages` table and per-user rows in `learner_languages`, each with its own progress and level
history. A Russian-speaking user can use the Uzbek interface while learning Japanese and German.

The `languages` table records each language's script, direction and which proficiency levels
actually have published content. The UI shows "coming soon" for levels without content and
never assumes A1 to C2 exists for every language.
