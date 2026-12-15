import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/modules/i18n/navigation";
import { SettingsPanel } from "@/modules/identity/components/settings/settings-panel";
import { PrivacyPanel } from "@/modules/privacy";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("App");
  return { title: t("settings") };
}

/** Account settings. Password and authenticators live on the security page. */
export default async function SettingsPage() {
  const t = await getTranslations("Settings");
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground">
          {t.rich("securityNote", {
            link: (chunks) => (
              <Link href="/security" className="text-primary underline underline-offset-4">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </div>
      <SettingsPanel />
      <PrivacyPanel />
    </div>
  );
}
