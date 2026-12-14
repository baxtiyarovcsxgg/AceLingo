import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { LoadingState } from "@/components/patterns/loading-state";
import { type EnabledLocale } from "@/modules/i18n";
import { NewPasswordForm } from "@/modules/identity/components/new-password-form";
import { RecoveryGate } from "@/modules/identity/components/recovery-gate";
import { AuthCard } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("resetTitle") };
}

/** Opened by a reset link (through /auth/recovery). Without a fresh recovery session it redirects. */
export default async function ResetPasswordPage() {
  const t = await getTranslations("Auth");
  const locale = (await getLocale()) as EnabledLocale;
  return (
    <AuthCard title={t("resetTitle")} lead={t("resetLead")}>
      <Suspense fallback={<LoadingState label={t("loading")} />}>
        <RecoveryGate locale={locale}>
          <NewPasswordForm />
        </RecoveryGate>
      </Suspense>
    </AuthCard>
  );
}
