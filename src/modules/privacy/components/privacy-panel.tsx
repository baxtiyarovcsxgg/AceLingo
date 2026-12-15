import { getFormatter, getTranslations } from "next-intl/server";
import { getExportStatus } from "../status";
import { ExportButton } from "./export-button";

/** Settings section: export my data, with the latest file's download link. */
export async function PrivacyPanel() {
  const t = await getTranslations("Privacy");
  const format = await getFormatter();
  const status = await getExportStatus();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: "long", timeStyle: "short" });
  return (
    <section aria-labelledby="privacy-title" className="flex flex-col gap-4 border-t pt-8">
      <h2 id="privacy-title" className="text-lg font-semibold">
        {t("title")}
      </h2>
      <p className="text-sm text-muted-foreground">{t("exportBody")}</p>
      {status.download ? (
        <p className="text-sm">
          {t.rich("ready", {
            date: when(status.download.completedAt),
            expires: when(status.download.expiresAt),
            link: (chunks) => (
              <a
                href={status.download!.url}
                className="font-medium text-primary underline underline-offset-4"
              >
                {chunks}
              </a>
            ),
          })}
        </p>
      ) : null}
      {status.nextAllowedAt ? (
        <p className="text-sm text-muted-foreground">
          {t("nextAllowed", { date: when(status.nextAllowedAt) })}
        </p>
      ) : null}
      <ExportButton disabled={status.nextAllowedAt !== null} />
      <p className="text-sm text-muted-foreground">{t("deletionSoon")}</p>
    </section>
  );
}
