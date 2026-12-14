# 0019. Organizations, memberships and the audit log

- Status: Accepted
- Date: 2026-12-14

## Context

Task 1.16 adds the tenant model from architecture section 7: organizations, memberships with
roles, platform admins, and an append-only audit log. Every later feature (invitations,
classrooms, teacher access to students) builds its authorization on these tables, so the rules
must hold in the database (threat T5: a user must not reach another tenant's data through the
app or the API directly).

## Decision

- **Tables.** `organizations` (type school, language_school, company, other, or personal),
  `organization_members` (one row per org, user and role; status active, suspended, revoked or
  left; optional `expires_at`), `private.platform_admins` (no grants, so only definer code reads
  it), and `audit_logs`.
- **Membership checks are functions.** `private.is_active_member(org, user, roles)` is the one
  place that decides membership: the row is active, not expired, and the organization is not
  soft-deleted. `is_org_member`, `is_org_admin` and `is_platform_admin` wrap it. Platform admin
  access also needs AAL2 (ADR 0018).
- **RLS.** Members see their organization; members see their own membership rows; organization
  admins see every row of their organization and its audit log. Admins may update only the
  name, logo and default language (column grants). All writes to memberships go through
  definer RPCs (task 1.17). Restrictive MFA policies cover all three tables.
- **Invariants in the database.** A deferred constraint trigger keeps at least one active
  institution admin in every live non-personal organization, and allows staff roles in a
  personal organization only to its owner. Errors carry stable codes (`last_admin`,
  `personal_org_staff`) for the UI to translate.
- **RPCs.** `create_organization` checks the caller with `private.assert_can_join()` (signed
  in, MFA satisfied, eligible, adult under the country's age rule), refuses unreviewed countries
  and more than five organizations a day, and makes the caller its institution admin.
  `ensure_personal_organization` is idempotent and gives a private tutor one personal
  organization where they are both teacher and admin. Refusals use typed codes
  (`personal_not_allowed`, `country_not_reviewed`, `rate_limited`, `slug_taken`, `not_eligible`).
- **Audit log.** Append-only (update and delete raise), no foreign keys so entries outlive
  their subjects, metadata limited to an allow-list of non-personal keys, and the IP column is
  never granted to clients. It is written only by `private.audit()` from definer code.
- **Deferred.** Partitioning `audit_logs` by month waits until volume needs it. Retention and
  purge go with the deletion job (ADR 0012).

## Consequences

- pgTAP `007_organizations` holds the persona matrix (admin, teacher, student, revoked,
  expired, other-org admin, outsider, platform admin with and without MFA, member of a deleted
  organization) and must grow with every new organization-scoped table.
- The security invariant test lists the new definer functions; adding one means updating it.
