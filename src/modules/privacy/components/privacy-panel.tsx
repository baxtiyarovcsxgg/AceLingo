import { getFormatter, getTranslations } from "next-intl/server";
import { getExportStatus, hasPasswordSignIn } from "../status";
import { DeleteAccountForm } from "./delete-account-form";
import { ExportButton } from "./export-button";

/** Export my data, with the latest file's download link. Also shown on the locked screen. */
export async function ExportSection({ headingLevel = "h2" }: { headingLevel?: "h2" | "h3" }) {
  const t = await getTranslations("Privacy");
  const format = await getFormatter();
  const status = await getExportStatus();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: "long", timeStyle: "short" });
  const Heading = headingLevel;
  return (
    <section aria-labelledby="export-title" className="flex flex-col gap-4">
      <Heading id="export-title" className="text-base font-semibold">
        {t("exportTitle")}
      </Heading>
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
    </section>
  );
}

/** Settings section: export my data and delete my account. */
export async function PrivacyPanel() {
  const t = await getTranslations("Privacy");
  const hasPassword = await hasPasswordSignIn();
  return (
    <section aria-labelledby="privacy-title" className="flex flex-col gap-6 border-t pt-8">
      <h2 id="privacy-title" className="text-lg font-semibold">
        {t("title")}
      </h2>
      <ExportSection headingLevel="h3" />
      <section aria-labelledby="delete-title" className="flex flex-col gap-4">
        <h3 id="delete-title" className="text-base font-semibold">
          {t("deletion.title")}
        </h3>
        <p className="text-sm text-muted-foreground">{t("deletion.body", { days: 30 })}</p>
        <DeleteAccountForm hasPassword={hasPassword} />
      </section>
    </section>
  );
}
