import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/modules/i18n/navigation";
import { AuthCard } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("passwordUpdatedTitle") };
}

/** After a reset: every session has been signed out, so the user signs in again. */
export default async function PasswordUpdatedPage() {
  const t = await getTranslations("Auth");
  return (
    <AuthCard title={t("passwordUpdatedTitle")} lead={t("passwordUpdatedBody")}>
      <Button asChild variant="brand" size="lg">
        <Link href="/sign-in">{t("toSignIn")}</Link>
      </Button>
    </AuthCard>
  );
}
