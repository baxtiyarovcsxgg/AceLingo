import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/patterns/coming-soon";
import { DailyGoalCard, DashboardGreeting } from "@/modules/identity/components/dashboard-greeting";
import { MyLanguagesCard } from "@/modules/learning";
import { MyOrganizationsCard } from "@/modules/organizations";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("App");
  return { title: t("dashboard") };
}

/** The signed-in home: the user's real languages, goal and organizations, nothing invented. */
export default async function DashboardPage() {
  const t = await getTranslations("Dashboard");
  const tc = await getTranslations("Common");
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <DashboardGreeting />
      <MyLanguagesCard />
      <div className="grid gap-6 md:grid-cols-2">
        <DailyGoalCard />
        <MyOrganizationsCard />
      </div>
      <ComingSoon
        icon={<BookOpen />}
        badge={tc("soon")}
        title={t("coursesTitle")}
        description={t("coursesBody")}
      />
    </div>
  );
}
