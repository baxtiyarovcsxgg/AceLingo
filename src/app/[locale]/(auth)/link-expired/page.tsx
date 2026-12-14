import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/modules/i18n/navigation";
import { ResendConfirmation } from "@/modules/identity/components/resend-confirmation";
import { AuthCard } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("linkInvalidTitle") };
}

/** Where an expired, reused or tampered confirmation link lands. */
export default async function LinkExpiredPage() {
  const t = await getTranslations("Auth");
  return (
    <AuthCard title={t("linkInvalidTitle")} lead={t("linkInvalidBody")}>
      <ResendConfirmation />
      <Button asChild variant="link">
        <Link href="/sign-in">{t("toSignIn")}</Link>
      </Button>
    </AuthCard>
  );
}
