import { Languages } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/patterns/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/modules/i18n/navigation";
import { getMyLanguages } from "../languages";

/** Dashboard card: the learner's active and paused languages with their current level. */
export async function MyLanguagesCard() {
  const t = await getTranslations("Languages");
  const languages = (await getMyLanguages()).filter((item) => item.status !== "archived");

  if (languages.length === 0) {
    return (
      <EmptyState
        icon={<Languages />}
        title={t("emptyTitle")}
        description={t("emptyBody")}
        action={
          <Button asChild variant="brand">
            <Link href="/languages">{t("addTitle")}</Link>
          </Button>
        }
      />
    );
  }

  return (
    <Card role="region" aria-labelledby="my-languages-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="my-languages-title" className="text-lg font-semibold">
          {t("dashboardTitle")}
        </h2>
        <Button asChild variant="secondary" size="sm">
          <Link href="/languages">{t("manage")}</Link>
        </Button>
      </div>
      <ul className="flex flex-col divide-y">
        {languages.map((language) => (
          <li
            key={language.id}
            className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
          >
            <span className="flex items-center gap-2">
              <span lang={language.code} className="font-medium">
                {language.name}
              </span>
              {language.isPrimary ? <Badge>{t("primary")}</Badge> : null}
              {language.status === "paused" ? (
                <Badge variant="outline">{t("status.paused")}</Badge>
              ) : null}
            </span>
            <span className="text-sm text-muted-foreground">
              {language.selfLevel
                ? t("levelValue", { level: language.selfLevel.label })
                : t("levelNotSet")}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
