import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/patterns/coming-soon";
import { Button } from "@/components/ui/button";
import { Link } from "@/modules/i18n/navigation";

/** Placeholder until email sign-up and sign-in land (task 1.12). */
export async function AuthComingSoon() {
  const t = await getTranslations("Auth");
  const tc = await getTranslations("Common");
  return (
    <ComingSoon
      headingLevel="h1"
      badge={tc("soon")}
      title={t("comingSoonTitle")}
      description={t("comingSoonBody")}
      action={
        <Button asChild variant="secondary">
          <Link href="/">{t("backHome")}</Link>
        </Button>
      }
    />
  );
}
