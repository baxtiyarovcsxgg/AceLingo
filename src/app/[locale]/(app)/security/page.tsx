import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SecurityPanel } from "@/modules/identity/components/security-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("App");
  return { title: t("security") };
}

/** Account security. Sits behind the app layout's AccountGate, so the user is at aal2 if needed. */
export default async function SecurityPage() {
  const t = await getTranslations("App");
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("security")}</h1>
      <SecurityPanel />
    </div>
  );
}
