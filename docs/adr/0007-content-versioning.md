# 0007. Content versioning

- Status: Accepted
- Date: 2026-12-14

## Decision

Courses, lessons, exercises and exam content are stored as immutable version rows. Each item
has a `published_version_id` pointer. Drafting creates a new version, publishing moves the
pointer, and rollback moves it back. Learners only ever read published versions. Exam material
is published only after quality review.

Built with the CMS in Phases 2 and 4.
