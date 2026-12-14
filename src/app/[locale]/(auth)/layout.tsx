import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { Link } from "@/modules/i18n/navigation";
import { HeaderControls } from "../_shell/header-controls";
import { SkipLink } from "../_shell/skip-link";

/** Centred single-card layout for sign-in, sign-up, verification, reset and MFA. */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const tc = await getTranslations("Common");
  return (
    <>
      <SkipLink label={tc("skipToContent")} />
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link
          href="/"
          className="rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Logo />
        </Link>
        <HeaderControls />
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="flex flex-1 items-start justify-center px-4 py-10 outline-none sm:items-center"
      >
        <div className="w-full max-w-md">{children}</div>
      </main>
    </>
  );
}
