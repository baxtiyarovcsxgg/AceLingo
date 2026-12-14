# 0011. Data lifecycle

- Status: Accepted; account-deletion mechanism amended by [0012](0012-manual-account-deletion-first.md)
- Date: 2026-12-14

## Decision

- Self-service export of every user-owned table, produced under the user's own session.
- Account deletion: a request starts a 30-day grace period, then the account is purged.
  Learning records belong to the user, not the organization; organizations lose access when a
  membership ends.
- Consent records and level history are append-only.
- Audit logs store only allow-listed fields; IP addresses are truncated, hidden from school
  admins and removed after 90 days; a deleted user's entries are re-labelled with an untraceable
  ID.
- Retention periods per data type follow section 8 of the architecture document and are
  subject to legal review.
