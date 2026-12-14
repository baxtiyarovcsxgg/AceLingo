import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignInForm } from "@/modules/identity/components/sign-in-form";
import { OAuthButtons } from "@/modules/identity/components/oauth-buttons";
import { AuthCard } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("signInTitle") };
}

export default async function SignInPage() {
  const t = await getTranslations("Auth");
  return (
    <AuthCard title={t("signInTitle")} lead={t("signInLead")}>
      <OAuthButtons />
      <SignInForm />
    </AuthCard>
  );
}
