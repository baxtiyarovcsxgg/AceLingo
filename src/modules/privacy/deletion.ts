import { z } from "zod";

/**
 * Account deletion (task 1.22, architecture section 8, ADR 0012): a request starts a 30-day
 * grace period during which the account is locked; the purge worker removes it afterwards
 * (ADR 0028).
 */
export const gracePeriodDays = 30;

/** How recent a sign-in must be to delete an account that has no password (Google). */
export const recentSignInSeconds = 10 * 60;

type MethodReference = string | { method: string; timestamp: number };

/** True when the session's latest sign-in (any method) happened within the window. */
export function signedInRecently(
  amr: readonly MethodReference[] | undefined,
  nowSeconds: number,
  windowSeconds = recentSignInSeconds,
): boolean {
  return (amr ?? []).some(
    (entry) =>
      typeof entry === "object" &&
      entry.timestamp <= nowSeconds + 60 &&
      nowSeconds - entry.timestamp < windowSeconds,
  );
}

/** Messages are keys under `Privacy.deletion.errors`. */
export const deletionSchema = z.object({
  password: z.string().max(200).optional(),
  confirm: z.literal(true, "confirmRequired"),
});
export type DeletionInput = z.input<typeof deletionSchema>;

/** Deletion refusals mapped to `Privacy.deletion.errors` keys. */
export function deletionErrorCode(message: string | undefined) {
  switch (message) {
    case "sole_admin":
      return "soleAdmin";
    case "deletion_already_requested":
      return "alreadyRequested";
    case "no_deletion_requested":
      return "notRequested";
    case "purge_in_progress":
      return "purgeInProgress";
    default:
      return "unexpected";
  }
}
