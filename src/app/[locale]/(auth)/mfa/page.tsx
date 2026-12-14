import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { LoadingState } from "@/components/patterns/loading-state";
import { type EnabledLocale } from "@/modules/i18n";
import { MfaChallenge } from "@/modules/identity/components/mfa-challenge";
import { AuthCard } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("mfaTitle") };
}

/** The code challenge after sign-in, or before a password reset, for accounts with MFA. */
export default async function MfaPage({ searchParams }: PageProps<"/[locale]/mfa">) {
  const t = await getTranslations("Auth");
  const locale = (await getLocale()) as EnabledLocale;
  return (
    <AuthCard title={t("mfaTitle")} lead={t("mfaLead")}>
      <Suspense fallback={<LoadingState label={t("loading")} />}>
        <MfaChallenge
          locale={locale}
          target={searchParams.then((params) =>
            typeof params.next === "string" ? params.next : undefined,
          )}
        />
      </Suspense>
    </AuthCard>
  );
}
