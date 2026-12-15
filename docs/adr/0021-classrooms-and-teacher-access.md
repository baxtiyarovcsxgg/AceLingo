# 0021. Classrooms, teacher access and profile visibility

- Status: Accepted
- Date: 2026-12-15

## Context

Task 1.18 adds classrooms. Architecture R3 requires that classroom access ends the moment the
organization membership behind it stops counting (suspended, revoked, left, expired), the
organization is deleted, or the classroom is archived. R2 requires profiles of other people to
be visible only to those who share an organization (as its admin) or a classroom, without a
view that bypasses RLS.

## Decision

- **Tables.** `classrooms` (organization, name, language, optional framework and target level
  through composite foreign keys to the catalogs, `archived_at`) and `classroom_members`
  (primary key classroom, user, role; role teacher or student; status active or removed). A
  composite foreign key `(classroom_id, org_id)` makes the database reject a member whose
  organization differs from the classroom's.
- **One helper decides classroom access.** `private.classroom_role(classroom, user)` returns a
  role only if the classroom membership is active, the classroom is not archived, and the
  user holds an active, unexpired membership in the same live organization with a matching
  role (teacher or institution admin for a classroom teacher, student for a student). Every
  classroom policy uses it. `private.can_teach_student(student, org?)` is true when some
  classroom gives the caller `teacher` and the student `student` through that helper.
- **Policies.** Admins of the organization read every classroom, archived ones included, and
  create classrooms. Teachers and students read classrooms and member lists through
  `classroom_role`. A teacher may rename their classroom; a trigger refuses any other column
  change by a non-admin. Teachers see the organization membership rows of students they
  teach. Classrooms are archived, never deleted by users.
- **Membership changes.** Only `set_classroom_member(classroom, user, role, active)` writes
  classroom members: admins manage everyone, a teacher of that classroom manages students,
  and the person must already hold the matching organization role. A trigger on
  `organization_members` marks classroom memberships removed when the organization role
  behind them is revoked, left or changed. A suspension leaves the rows, because it can be
  lifted; `classroom_role` already refuses them. Creation, archiving and membership changes
  are audited.
- **Profiles (R2).** `private.can_see_profile(user)` allows admins of an organization where
  both are active members, and people who share a live classroom. Students do not see other
  students outside a shared classroom.
- **Permission checks are NULL-safe.** A refusal condition that combines a helper returning
  NULL is wrapped in `coalesce(..., false)`. The pgTAP suite caught one such gap during this
  task.

## Consequences

- pgTAP `009_classrooms` holds the R3 matrix: for each of suspended, revoked, left, expired,
  organization deleted and classroom archived, the same session reads nothing of the classroom,
  its members or the teacher's profile; a classroom membership with the wrong organization role
  grants nothing.
- Tables added later for classroom work (Phase 4 assignments, submissions) and
  `learner_languages` (task 1.19) must use `classroom_role` or `can_teach_student` and get the
  same matrix.
