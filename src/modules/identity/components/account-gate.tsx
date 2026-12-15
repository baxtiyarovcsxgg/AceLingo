import { ShieldAlert } from "lucide-react";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { StatePanel } from "@/components/patterns/state-panel";
import { type EnabledLocale, isEnabledLocale } from "@/modules/i18n";
import { redirect } from "@/modules/i18n/navigation";
import { DeletionPending } from "@/modules/privacy";
import { getAccountSettings, getAssurance, getCurrentAccount } from "../account";
import { needsChallenge } from "../mfa";
import {
  afterSignInPath,
  applyPreferencesCookie,
  mfaChallengePath,
  onboardingPath,
  signInPath,
} from "../routes";
import { ApplyStoredPreferences } from "./apply-stored-preferences";
import { EligibilityForm } from "./eligibility-form";
import { SignOutButton } from "./sign-out-button";

/**
 * Server-side guard for signed-in pages: the proxy already redirects signed-out visitors, and
 * this checks again where the page renders. Accounts that have not passed the age gate see why
 * instead of the app: a pending account (created by Google sign-in) gets the eligibility step,
 * a rejected one an explanation, and an unfinished onboarding is resumed. Postgres RLS remains the final authority on every row.
 */
export async function AccountGate({
  locale,
  children,
}: {
  locale: EnabledLocale;
  children: ReactNode;
}) {
  // An account with an authenticator sees nothing (RLS hides its rows) until the code.
  const assurance = await getAssurance();
  if (!assurance.level) redirect({ href: signInPath, locale });
  if (needsChallenge(assurance)) redirect({ href: mfaChallengePath, locale });

  const account = await getCurrentAccount();
  if (!account) redirect({ href: signInPath, locale });
  if (account?.deletionScheduledFor) {
    // During the grace period the account can only keep itself or export its data.
    const ta = await getTranslations("Auth");
    return (
      <DeletionPending
        scheduledFor={account.deletionScheduledFor}
        signOut={<SignOutButton locale={locale} label={ta("signOut")} />}
      />
    );
  }
  if (account?.eligibility === "eligible") {
    // Eligible accounts finish onboarding before the app opens; the step is in the database.
    if (account.onboardingStep !== "completed") redirect({ href: onboardingPath, locale });
    if ((await cookies()).has(applyPreferencesCookie)) {
      // First page after sign-in: switch to the stored language, then the stored theme.
      const settings = await getAccountSettings();
      if (settings && isEnabledLocale(settings.uiLocale) && settings.uiLocale !== locale) {
        redirect({ href: afterSignInPath, locale: settings.uiLocale });
      }
      return (
        <>
          <ApplyStoredPreferences theme={settings?.theme} />
          {children}
        </>
      );
    }
    return children;
  }

  const t = await getTranslations("Auth");
  if (account?.eligibility === "pending") {
    // Accounts created by Google sign-in declare here before they can use the app.
    return (
      <section className="mx-auto flex w-full max-w-md flex-col gap-6 rounded-xl border bg-surface p-6 text-surface-foreground shadow-card sm:p-8">
        <header className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold">{t("eligibilityTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t("eligibilityLead")}</p>
        </header>
        <EligibilityForm currentYear={new Date().getUTCFullYear()} />
        <SignOutButton locale={locale} label={t("signOut")} />
      </section>
    );
  }

  return (
    <StatePanel
      headingLevel="h1"
      icon={<ShieldAlert />}
      title={t("notEligibleTitle")}
      description={t("notEligibleBody")}
      action={<SignOutButton locale={locale} label={t("signOut")} />}
    />
  );
}
