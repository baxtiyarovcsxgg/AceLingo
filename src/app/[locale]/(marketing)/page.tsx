import { ArrowRight, Layers, School, Sparkles } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/modules/i18n/navigation";

const PILLARS = [
  { key: "AllInOne", Icon: Layers },
  { key: "Ai", Icon: Sparkles },
  { key: "Schools", Icon: School },
] as const;

export default async function Home() {
  const t = await getTranslations("Marketing");
  const th = await getTranslations("Home");
  return (
    <>
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-40 h-96 bg-[radial-gradient(ellipse_at_center,var(--gradient-to)_0%,transparent_65%)] opacity-25"
        />
        <div className="relative mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-4 py-20 sm:px-6 sm:py-28">
          <p className="text-sm font-medium text-primary">{th("tagline")}</p>
          <h1 className="max-w-3xl text-4xl leading-tight font-semibold sm:text-5xl">
            {t("heroTitle")}
          </h1>
          <p className="max-w-2xl text-lg text-muted-foreground">{t("heroBody")}</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="brand" size="lg">
              <Link href="/sign-up">
                {t("getStarted")} <ArrowRight className="rtl:-scale-x-100" />
              </Link>
            </Button>
            <Button asChild variant="secondary" size="lg">
              <Link href="/sign-in">{t("signIn")}</Link>
            </Button>
          </div>
        </div>
      </section>
      <section aria-labelledby="pillars" className="mx-auto w-full max-w-6xl px-4 pb-24 sm:px-6">
        <h2 id="pillars" className="mb-6 text-2xl font-semibold">
          {t("pillarsTitle")}
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {PILLARS.map(({ key, Icon }) => (
            <li key={key}>
              <Card className="h-full">
                <CardHeader>
                  <span
                    aria-hidden
                    className="mb-2 inline-flex size-10 items-center justify-center rounded-md bg-subtle text-subtle-foreground"
                  >
                    <Icon className="size-5" />
                  </span>
                  <CardTitle>{t(`pillar${key}Title`)}</CardTitle>
                  <CardDescription className="text-base">{t(`pillar${key}Body`)}</CardDescription>
                </CardHeader>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
