import { GraduationCap } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Progress } from "@/components/ui/progress";
import { type EnabledLocale } from "@/modules/i18n";
import { redirect } from "@/modules/i18n/navigation";
import {
  administersOrganization,
  ContinueButton,
  CreateOrganizationForm,
} from "@/modules/organizations";
import { getLearnableLanguages } from "@/modules/learning";
import { getAssurance, getCurrentAccount, getProfileDefaults } from "../../account";
import { finishOnboarding } from "../../actions";
import { needsChallenge } from "../../mfa";
import { stepNumber, visibleStepCount } from "../../onboarding";
import { afterSignInPath, mfaChallengePath, signInPath } from "../../routes";
import { SignOutButton } from "../sign-out-button";
import { FirstLanguageStep } from "./first-language-step";
import { IntentStep } from "./intent-step";
import { LocaleStep } from "./locale-step";
import { ProfileStep } from "./profile-step";
import { BackButton } from "./step-parts";

/**
 * The onboarding screen. The step comes from the database on every render, so a closed
 * browser or another device resumes at the same place. Accounts that are not eligible, or
 * have finished, go to the dashboard, where the account gate decides what they see.
 */
export async function OnboardingFlow({ locale }: { locale: EnabledLocale }) {
  const assurance = await getAssurance();
  if (!assurance.level) redirect({ href: signInPath, locale });
  if (needsChallenge(assurance)) redirect({ href: mfaChallengePath, locale });
  const account = await getCurrentAccount();
  if (!account) return redirect({ href: signInPath, locale });
  if (
    account.eligibility !== "eligible" ||
    account.onboardingStep === "completed" ||
    account.deletionScheduledFor
  ) {
    return redirect({ href: afterSignInPath, locale });
  }

  const t = await getTranslations("Onboarding");
  const step = account.onboardingStep;
  const number = stepNumber(step) ?? visibleStepCount;
  const intent = account.onboardingIntent ?? "learn";
  const titleKey =
    step === "role_setup" ? (`roleTitle.${intent}` as const) : (`${step}Title` as const);
  const leadKey =
    step === "role_setup" ? (`roleLead.${intent}` as const) : (`${step}Lead` as const);

  let body: React.ReactNode;
  if (step === "locale") body = <LocaleStep />;
  else if (step === "intent") body = <IntentStep current={account.onboardingIntent} />;
  else if (step === "profile")
    body = <ProfileStep defaults={await getProfileDefaults(account.id)} />;
  else if (intent === "learn")
    body = <FirstLanguageStep languages={await getLearnableLanguages()} />;
  else if (intent === "teach") {
    body = (
      <ContinueButton
        prepare="personal"
        icon={<GraduationCap aria-hidden />}
        label={t("startTeaching")}
        onDone={finishOnboarding}
      />
    );
  } else if (await administersOrganization()) {
    // Created on an earlier visit; finishing failed or the browser closed in between.
    body = <ContinueButton label={t("continueWithSchool")} onDone={finishOnboarding} />;
  } else {
    body = (
      <CreateOrganizationForm
        defaultCountry={account.residenceCountry ?? ""}
        onCreated={finishOnboarding}
      />
    );
  }

  return (
    <section className="flex flex-col gap-6 rounded-xl border bg-surface p-6 text-surface-foreground shadow-card sm:p-8">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-primary">
          {t("stepOf", { step: number, total: visibleStepCount })}
        </p>
        <Progress
          value={(number / visibleStepCount) * 100}
          aria-label={t("stepOf", { step: number, total: visibleStepCount })}
        />
      </div>
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold">{t(titleKey)}</h1>
        <p className="text-sm text-muted-foreground">{t(leadKey)}</p>
      </header>
      {body}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        {step === "role_setup" ? <BackButton to="profile" /> : <span />}
        <SignOutButton locale={locale} label={t("signOut")} compact />
      </footer>
    </section>
  );
}
