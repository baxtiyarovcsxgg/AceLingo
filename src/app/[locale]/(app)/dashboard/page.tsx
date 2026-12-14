import { LayoutDashboard } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ComingSoon } from "@/components/patterns/coming-soon";

export default async function DashboardPage() {
  const t = await getTranslations("App");
  const tc = await getTranslations("Common");
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("dashboard")}</h1>
      <ComingSoon
        icon={<LayoutDashboard />}
        badge={tc("soon")}
        title={t("dashboardTitle")}
        description={t("dashboardBody")}
      />
    </div>
  );
}
