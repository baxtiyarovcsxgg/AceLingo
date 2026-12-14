import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { Link } from "@/modules/i18n/navigation";
import { HeaderControls } from "../_shell/header-controls";
import { SkipLink } from "../_shell/skip-link";

export default async function MarketingLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("Marketing");
  const tc = await getTranslations("Common");
  return (
    <>
      <SkipLink label={tc("skipToContent")} />
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Logo />
          </Link>
          <nav aria-label={t("navLabel")} className="flex items-center gap-2">
            <div className="hidden sm:block">
              <HeaderControls />
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/sign-in">{t("signIn")}</Link>
            </Button>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {children}
      </main>
      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:px-6">
          <p>{t("footer")}</p>
          <div className="sm:hidden">
            <HeaderControls />
          </div>
        </div>
      </footer>
    </>
  );
}
