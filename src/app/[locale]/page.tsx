import { getTranslations } from "next-intl/server";

// Placeholder until the marketing shell (task 1.8).
export default async function Home() {
  const t = await getTranslations("Home");
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-4xl font-semibold tracking-tight">AceLingo</h1>
      <p className="text-lg text-muted-foreground">{t("tagline")}</p>
    </main>
  );
}
