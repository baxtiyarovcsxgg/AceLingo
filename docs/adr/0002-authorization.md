# 0002. Authorization: roles per membership, enforced twice

- Status: Accepted
- Date: 2026-12-14

## Decision

- Roles belong to memberships (`organization_members.role`: `institution_admin`, `teacher`,
  `student`), so one person can hold different roles in different organizations. Only Platform
  Admin is global, stored in `private.platform_admins`, granted by migration or CLI only, and
  requires an AAL2 (MFA) session.
- RBAC maps roles to permissions in `access/permissions.ts`; ABAC adds attribute checks
  (membership status and expiry, classroom co-membership, organization type, entitlements).
- Every Server Action and route handler calls `authorize(actor, action, resource)`.
- Postgres Row Level Security is the final authority on every table. Privileged writes
  (memberships, roles, invitations, ownership) go only through `SECURITY DEFINER` functions in a
  private schema with `search_path` pinned, `EXECUTE` revoked from `public` and `anon`, which
  re-check the caller and write the audit log in the same transaction.
- No role claims in the JWT: revoking a membership takes effect on the next query.
- Teacher access to a student requires four active memberships (both in the classroom, both in
  its organization).

## Consequences

Frontend role checks are only for display. Every policy ships with pgTAP persona tests.
