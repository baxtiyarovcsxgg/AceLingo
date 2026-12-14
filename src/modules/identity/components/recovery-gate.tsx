import type { ReactNode } from "react";
import { type EnabledLocale } from "@/modules/i18n";
import { redirect } from "@/modules/i18n/navigation";
import { hasRecoverySession } from "../account";
import { resetLinkInvalidPath } from "../routes";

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
  return children;
}
