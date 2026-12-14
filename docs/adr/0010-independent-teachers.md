# 0010. Personal organizations for independent teachers

- Status: Accepted
- Date: 2026-12-14

## Decision

An independent teacher gets a `personal` organization, created on demand by
`ensure_personal_organization`, with exactly one admin who is also the teacher. Solo and school
teachers then share one authorization model and RLS has no special case. A teacher may belong
to several organizations at once.
