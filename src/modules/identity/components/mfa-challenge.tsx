import { getTranslations } from "next-intl/server";
import { type EnabledLocale } from "@/modules/i18n";
import { redirect } from "@/modules/i18n/navigation";
import { getAssurance } from "../account";
import { challengeTargets, isChallengeTarget, needsChallenge } from "../mfa";
import { afterSignInPath, signInPath } from "../routes";
import { MfaChallengeForm } from "./mfa-challenge-form";
import { SignOutButton } from "./sign-out-button";

/**
 * Server half of the code challenge: signed-out visitors go to sign-in, and sessions that need
 * no code continue straight on. Also explains what to do without the authenticator.
 */
export async function MfaChallenge({
  locale,
  target,
}: {
  locale: EnabledLocale;
  target: Promise<string | undefined>;
}) {
  const [assurance, next] = await Promise.all([getAssurance(), target]);
  if (!assurance.level) redirect({ href: signInPath, locale });
  if (!needsChallenge(assurance)) {
    redirect({ href: isChallengeTarget(next) ? challengeTargets[next] : afterSignInPath, locale });
  }

  const t = await getTranslations("Auth");
  const factors = assurance.factors.map((factor, i) => ({
    id: factor.id,
    label: t("authenticatorLabel", { n: i + 1 }),
  }));
  return (
    <>
      <MfaChallengeForm factors={factors} target={isChallengeTarget(next) ? next : undefined} />
      <details className="rounded-md border p-3 text-sm">
        <summary className="cursor-pointer font-medium">{t("mfaLostTitle")}</summary>
        <p className="mt-2 text-muted-foreground">{t("mfaLostBody")}</p>
      </details>
      <SignOutButton locale={locale} label={t("signOut")} />
    </>
  );
}
