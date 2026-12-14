# 0009. Framework-native proficiency levels

- Status: Accepted
- Date: 2026-12-14

## Decision

`proficiency_frameworks` (CEFR, JLPT, TOPIK, HSK, ...) and `proficiency_levels` (ordered per
framework) replace a CEFR-only enum. Each language declares which frameworks apply. Every level
maps to an approximate CEFR band so the app can say "about B1" across languages, but the stored
level is always framework-native. Composite foreign keys reject a level from the wrong
framework. Level changes are appended to an immutable history.
