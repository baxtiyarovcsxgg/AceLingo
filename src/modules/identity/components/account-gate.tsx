import { ShieldAlert, UserCog } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { StatePanel } from "@/components/patterns/state-panel";
import { type EnabledLocale } from "@/modules/i18n";
import { redirect } from "@/modules/i18n/navigation";
import { getCurrentAccount } from "../account";
import { signInPath } from "../routes";
import { SignOutButton } from "./sign-out-button";

/**
 * Server-side guard for signed-in pages: the proxy already redirects signed-out visitors, and
 * this checks again where the page renders. Accounts that have not passed the age gate see why
 * instead of the app. Postgres RLS remains the final authority on every row.
 */
export async function AccountGate({
  locale,
  children,
}: {
  locale: EnabledLocale;
  children: ReactNode;
}) {
  const account = await getCurrentAccount();
  if (!account) redirect({ href: signInPath, locale });
  if (account?.eligibility === "eligible") return children;

  const t = await getTranslations("Auth");
  const rejected = account?.eligibility === "rejected";
  return (
    <StatePanel
      headingLevel="h1"
      icon={rejected ? <ShieldAlert /> : <UserCog />}
      title={rejected ? t("notEligibleTitle") : t("pendingTitle")}
      description={rejected ? t("notEligibleBody") : t("pendingBody")}
      action={<SignOutButton locale={locale} label={t("signOut")} />}
    />
  );
}
