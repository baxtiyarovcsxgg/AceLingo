import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/modules/i18n/navigation";
import { AuthCard } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("oauthFailedTitle") };
}

/** Where a cancelled or failed Google sign-in lands. */
export default async function SignInFailedPage() {
  const t = await getTranslations("Auth");
  return (
    <AuthCard title={t("oauthFailedTitle")} lead={t("oauthFailedBody")}>
      <Button asChild variant="brand" size="lg">
        <Link href="/sign-in">{t("toSignIn")}</Link>
      </Button>
    </AuthCard>
  );
}
