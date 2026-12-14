import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { Link } from "@/modules/i18n/navigation";
import { AppNav } from "../_shell/app-nav";
import { HeaderControls } from "../_shell/header-controls";
import { MobileNav } from "../_shell/mobile-nav";
import { SkipLink } from "../_shell/skip-link";

/**
 * Signed-in shell: sidebar from the lg breakpoint, drawer below it. Access control joins in
 * task 1.12 (proxy redirect plus server-side checks); this layout holds no user data yet.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const tc = await getTranslations("Common");
  const t = await getTranslations("App");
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
              />
              <Logo compact className="lg:hidden" />
            </div>
            <HeaderControls />
          </header>
          <main id="main" tabIndex={-1} className="flex-1 px-4 py-8 outline-none sm:px-6">
            {children}
          </main>
        </div>
      </div>
    </>
  );
}
