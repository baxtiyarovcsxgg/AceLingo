import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { HeaderControls } from "../_shell/header-controls";
import { SkipLink } from "../_shell/skip-link";

/** Focused single-column layout for the onboarding steps: no app navigation yet. */
export default async function OnboardingLayout({ children }: { children: ReactNode }) {
  const tc = await getTranslations("Common");
  return (
    <>
      <SkipLink label={tc("skipToContent")} />
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Logo />
        <HeaderControls />
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="flex flex-1 items-start justify-center px-4 py-8 outline-none sm:py-12"
      >
        <div className="w-full max-w-xl">{children}</div>
      </main>
    </>
  );
}
