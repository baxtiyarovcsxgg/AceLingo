import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LanguagesManager } from "@/modules/learning";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("App");
  return { title: t("languages") };
}

/** The languages the user learns, their levels and statuses. */
export default async function LanguagesPage() {
  const t = await getTranslations("Languages");
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("description")}</p>
      </div>
      <LanguagesManager />
    </div>
  );
}
