import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { LoadingState } from "@/components/patterns/loading-state";
import { type EnabledLocale } from "@/modules/i18n";
import { OnboardingFlow } from "@/modules/identity/components/onboarding/onboarding-flow";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Onboarding");
  return { title: t("metaTitle") };
}

export default async function OnboardingPage() {
  const ta = await getTranslations("Auth");
  const locale = (await getLocale()) as EnabledLocale;
  return (
    <Suspense fallback={<LoadingState label={ta("loading")} />}>
      <OnboardingFlow locale={locale} />
    </Suspense>
  );
}
