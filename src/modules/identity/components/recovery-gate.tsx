import type { ReactNode } from "react";
import { type EnabledLocale } from "@/modules/i18n";
import { redirect } from "@/modules/i18n/navigation";
import { getAssurance, hasRecoverySession } from "../account";
import { needsChallenge } from "../mfa";
import { mfaChallengePath, resetLinkInvalidPath } from "../routes";

/**
 * Shows its children only in a session that an email link opened within the last hour. Anyone
 * else, signed in or not, is sent to the page that issues a new link. The Server Action checks
 * the same thing again before it changes the password.
 */
export async function RecoveryGate({
  locale,
  children,
}: {
  locale: EnabledLocale;
  children: ReactNode;
}) {
  if (!(await hasRecoverySession())) redirect({ href: resetLinkInvalidPath, locale });
  // The link proves the mailbox; an account with an authenticator also passes the code first.
  if (needsChallenge(await getAssurance())) {
    redirect({ href: { pathname: mfaChallengePath, query: { next: "reset" } }, locale });
  }
  return children;
}
