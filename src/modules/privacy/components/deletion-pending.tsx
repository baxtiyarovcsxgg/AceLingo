import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { CancelDeletionButton } from "./cancel-deletion-button";
import { ExportSection } from "./privacy-panel";

/**
 * What a signed-in account sees during the 30-day grace period instead of the app: the date
 * of deletion, a way to keep the account, and the data export. The database locks every
 * other write (ADR 0025).
 */
export async function DeletionPending({
  scheduledFor,
  signOut,
}: {
  scheduledFor: string;
  signOut: ReactNode;
}) {
  const t = await getTranslations("Privacy.deletion");
  const format = await getFormatter();
  return (
    <section className="mx-auto flex w-full max-w-xl flex-col gap-6 rounded-xl border bg-surface p-6 text-surface-foreground shadow-card sm:p-8">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold">{t("pendingTitle")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("pendingBody", {
            date: format.dateTime(new Date(scheduledFor), { dateStyle: "long" }),
          })}
        </p>
      </header>
      <CancelDeletionButton />
      <div className="border-t pt-6">
        <ExportSection />
      </div>
      <div>{signOut}</div>
    </section>
  );
}
