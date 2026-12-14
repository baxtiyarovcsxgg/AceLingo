import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "@/modules/identity/components/forgot-password-form";
import { AuthCard } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("resetLinkInvalidTitle") };
}

/** Where an expired, reused or tampered reset link lands, with a form for a new one. */
export default async function ResetLinkExpiredPage() {
  const t = await getTranslations("Auth");
  return (
    <AuthCard title={t("resetLinkInvalidTitle")} lead={t("resetLinkInvalidBody")}>
      <ForgotPasswordForm />
    </AuthCard>
  );
}
