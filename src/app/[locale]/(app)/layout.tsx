import { getLocale, getTranslations } from "next-intl/server";
import { type ReactNode, Suspense } from "react";
import { LoadingState } from "@/components/patterns/loading-state";
import { Logo } from "@/components/layout/logo";
import { type EnabledLocale } from "@/modules/i18n";
import { Link } from "@/modules/i18n/navigation";
import { AccountGate } from "@/modules/identity/components/account-gate";
import { AccountMenu } from "@/modules/identity/components/account-menu";
import { AppNav } from "../_shell/app-nav";
import { HeaderControls } from "../_shell/header-controls";
import { MobileNav } from "../_shell/mobile-nav";
import { SkipLink } from "../_shell/skip-link";

/**
 * Signed-in shell: sidebar from the lg breakpoint, drawer below it. The frame is static; the
 * account menu and the page stream in behind Suspense because they read the session. The
 * proxy redirects signed-out visitors, AccountGate checks again, and RLS has the last word.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const tc = await getTranslations("Common");
  const t = await getTranslations("App");
  const ta = await getTranslations("Auth");
  const locale = (await getLocale()) as EnabledLocale;
  return (
    <>
      <SkipLink label={tc("skipToContent")} />
      <div className="flex min-h-full flex-1">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 border-e bg-surface p-4 lg:flex">
          <Link
            href="/dashboard"
            className="rounded-md px-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Logo />
          </Link>
          <AppNav />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b bg-background/85 px-4 backdrop-blur sm:px-6">
            <div className="flex items-center gap-2">
              <MobileNav
                openLabel={tc("openMenu")}
                closeLabel={tc("closeMenu")}
                title={t("navLabel")}
                footer={<HeaderControls />}
              />
              <Logo compact className="lg:hidden" />
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden sm:block">
                <HeaderControls />
              </div>
              <Suspense fallback={null}>
                <AccountMenu locale={locale} />
              </Suspense>
            </div>
          </header>
          <main id="main" tabIndex={-1} className="flex-1 px-4 py-8 outline-none sm:px-6">
            <Suspense
              fallback={<LoadingState label={ta("loading")} className="mx-auto max-w-4xl" />}
            >
              <AccountGate locale={locale}>{children}</AccountGate>
            </Suspense>
          </main>
        </div>
      </div>
    </>
  );
}
