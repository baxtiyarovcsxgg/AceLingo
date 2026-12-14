import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { getTranslations } from "next-intl/server";
import { SignUpForm } from "@/modules/identity/components/sign-up-form";
import { OAuthButtons } from "@/modules/identity/components/oauth-buttons";
import { AuthCard } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("signUpTitle") };
}

/** The year changes rarely; caching it keeps the sign-up page in the static shell. */
async function currentYear() {
  "use cache";
  cacheLife("hours");
  return new Date().getUTCFullYear();
}

export default async function SignUpPage() {
  const t = await getTranslations("Auth");
  const year = await currentYear();
  return (
    <AuthCard title={t("signUpTitle")} lead={t("signUpLead")}>
      <OAuthButtons />
      <SignUpForm currentYear={year} />
    </AuthCard>
  );
}
