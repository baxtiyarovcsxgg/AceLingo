# 0020. Invitations, membership RPCs and school attestation

- Status: Accepted
- Date: 2026-12-14

## Context

Task 1.17 adds the write side of organization membership (architecture section 7) and the
code paths for under-age students joining through a school (U4). ADR 0019 made memberships
read-only through RLS; every change now needs a database function that checks the caller.

## Decision

- **Eight new RPCs, no table writes.** `invite_member`, `revoke_invitation`, `accept_invitation`,
  `change_member_role`, `revoke_membership`, `leave_organization`, `attest_student` and
  `revoke_attestation` join the two from ADR 0019. Each is a definer function with an empty
  search path, re-reads the caller's admin membership from the table (never from input),
  raises a stable code as the error message, and writes one audit row.
- **Invitation tokens.** 32 random bytes, base64url, returned once. Only the SHA-256 hash is
  stored, and the hash column is not readable through the API. Single use, 7 days by default
  and 14 at most, one open invitation per organization, address and role, 50 per organization
  per hour. Acceptance requires the caller's verified email to equal the invited address.
  Audit rows carry the invitation id, never the email.
- **Roles.** Teachers and students cannot invite. Inviting or promoting to institution admin,
  demoting an admin, and revoking an admin need AAL2. Nobody changes or revokes their own
  membership. Personal organizations invite students only, and their owner cannot leave. The
  last admin of an organization cannot leave (checked in the function, and again by the
  deferred trigger of ADR 0019). Staff roles are only for people at or above the consent age.
- **T5 on every join.** `accept_invitation` re-runs `registration_allowed` against the current
  rules on every call. `registration_allowed` gains the `school_invite` path with an
  invitation id. Below the consent age it returns `ok_school_attested` only when the
  `minor_onboarding` flag is on, the country's reviewed rule allows school attestation, and
  that exact invitation is a pending student invitation of a live, non-personal organization
  in the same country, with the current school agreement and an unrevoked attestation.
- **School attestation (U4).** `student_attestations` binds one attestation to one
  invitation. Only an admin with AAL2 creates it, and only for an organization with a row in
  `school_agreements` for the current agreement version (recorded by platform admins with the
  secret key; Phase 4 adds the contract flow). Withdrawing it suspends the student's
  membership at once. Teachers never see attestations.
- **Eligibility step with an invitation.** `complete_eligibility` takes an optional invite
  token. With a token, the declaration and the join run in one transaction, so a minor never
  becomes eligible without the membership the attestation is for. Without an attestation the
  refusal is recorded, as on the self path.
- **Production switch.** `private.feature_flags.minor_onboarding` is off. A production
  database refuses to enable it unless Uzbekistan's non-placeholder, unexpired rule allows
  school attestation.

## Consequences

- pgTAP `008_invitations` covers each threat row of section 7 and the U4 checks, including
  revoke-then-read in the same session.
- Deferred: email delivery of invitations (task 1.20), the invitation and attestation UI
  (with onboarding), the sign-up hook accepting an invite token for under-age email sign-ups,
  freezing an account whose only age basis was withdrawn (R5), and the nightly tidy job for
  expired invitations and memberships. Classroom memberships join `revoke_membership` in task
  1.18.
