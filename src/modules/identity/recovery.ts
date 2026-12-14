/**
 * A password may be set without the old one only in a session that an email link opened, and
 * only for as long as the link itself would have been valid (Supabase `otp_expiry`, 1 hour).
 * Supabase Auth records how a session was opened in the token's `amr` claim; a reset link is
 * recorded as `otp`, the same as a confirmation link, and both prove control of the mailbox,
 * which is all a reset proves. `recovery` is accepted too, in case Auth starts naming it.
 */
export const recoveryWindowSeconds = 60 * 60;

const emailProofMethods = new Set(["otp", "recovery"]);

export type AuthMethodReference = { method: string; timestamp: number };

/**
 * True when the session was opened by an email link within the recovery window. Plain string
 * entries (the RFC 8176 form) carry no time, so they never count as recent.
 */
export function hasRecentRecovery(
  amr: readonly (string | AuthMethodReference)[] | undefined,
  nowSeconds: number,
): boolean {
  return (amr ?? []).some(
    (entry) =>
      typeof entry === "object" &&
      emailProofMethods.has(entry.method) &&
      entry.timestamp <= nowSeconds + 60 &&
      nowSeconds - entry.timestamp < recoveryWindowSeconds,
  );
}
