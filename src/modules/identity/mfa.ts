/**
 * The AAL guard. Supabase Auth puts the session's assurance level in the access token (`aal`):
 * `aal1` after a password, link or Google sign-in, `aal2` after a second factor. A user with a
 * verified authenticator must reach `aal2` before the app shows them anything; the database
 * enforces the same rule on their rows (private.mfa_satisfied).
 */
export type AssuranceLevel = "aal1" | "aal2";

export type Assurance = {
  /** The session's level, or null when signed out. */
  level: AssuranceLevel | null;
  /** Verified authenticator factors, in enrolment order. */
  factors: { id: string; name: string }[];
};

/** At most two authenticators: the main one and a backup (the recovery path, ADR 0018). */
export const maxAuthenticators = 2;

/** True when a signed-in session must pass the code challenge before going further. */
export function needsChallenge(assurance: Assurance): boolean {
  return assurance.level === "aal1" && assurance.factors.length > 0;
}

/** Where a successful challenge may continue to; anything else goes to the dashboard. */
export const challengeTargets = { reset: "/reset-password", security: "/security" } as const;
export type ChallengeTarget = keyof typeof challengeTargets;

export function isChallengeTarget(value: unknown): value is ChallengeTarget {
  return typeof value === "string" && Object.hasOwn(challengeTargets, value);
}

/** The next free name for a new authenticator, so names stay unique per user. */
export function nextAuthenticatorName(existing: readonly string[], base: string): string {
  for (let i = 1; ; i++) {
    const name = `${base} ${i}`;
    if (!existing.includes(name)) return name;
  }
}

/** Supabase returns the QR code as raw SVG; an <img> needs it as a data URL. */
export function qrCodeDataUrl(qrCode: string): string {
  return qrCode.startsWith("data:")
    ? qrCode
    : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrCode)}`;
}
