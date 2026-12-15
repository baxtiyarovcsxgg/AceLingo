import { Target } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/modules/i18n/navigation";
import { getAccountSettings } from "../account";
import { settingsPath } from "../routes";

/** Dashboard heading, then a greeting with the user's name on its own line. */
export async function DashboardGreeting() {
  const t = await getTranslations("Dashboard");
  const settings = await getAccountSettings();
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      {/* The greeting stands on its own line, with no punctuation added: a name may end in a
          period, and each language punctuates differently. */}
      {settings ? <p className="text-lg">{t("greeting", { name: settings.displayName })}</p> : null}
      <p className="text-muted-foreground">{t("intro")}</p>
    </div>
  );
}

/**
 * The daily goal the user chose. Minutes count once lessons open, so the card says so instead
 * of showing an invented progress bar.
 */
export async function DailyGoalCard() {
  const t = await getTranslations("Dashboard");
  const settings = await getAccountSettings();
  if (!settings) return null;
  return (
    <Card role="region" aria-labelledby="daily-goal-title">
      <div className="flex items-center gap-2">
        <Target aria-hidden className="size-5 text-muted-foreground" />
        <h2 id="daily-goal-title" className="text-lg font-semibold">
          {t("dailyGoalTitle")}
        </h2>
      </div>
      <p className="text-2xl font-semibold">
        {t("dailyGoalValue", { minutes: settings.dailyGoalMinutes })}
      </p>
      <p className="text-sm text-muted-foreground">{t("dailyGoalHint")}</p>
      <div>
        <Button asChild variant="secondary" size="sm">
          <Link href={settingsPath}>{t("changeGoal")}</Link>
        </Button>
      </div>
    </Card>
  );
}
