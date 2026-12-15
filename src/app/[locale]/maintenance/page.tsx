import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/layout/logo";
import { serverEnv } from "@/lib/env/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Maintenance");
  return { title: t("title"), robots: { index: false } };
}

/**
 * Shown for every page while MAINTENANCE_MODE is on (the proxy rewrites to it), for example
 * during a restore from backup. Nothing here reads the database or the session.
 */
export default async function MaintenancePage() {
  if (serverEnv.MAINTENANCE_MODE !== "on") notFound();
  const t = await getTranslations("Maintenance");
  return (
    <main
      id="main"
      className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center"
    >
      <Logo />
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="max-w-md text-muted-foreground">{t("body")}</p>
    </main>
  );
}
