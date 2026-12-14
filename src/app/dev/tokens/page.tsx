import type { Metadata } from "next";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";

export const metadata: Metadata = { title: "Design tokens · AceLingo" };

const SURFACES = [
  ["background", "foreground"],
  ["surface", "surface-foreground"],
  ["surface-raised", "surface-foreground"],
  ["muted", "muted-foreground"],
  ["subtle", "subtle-foreground"],
] as const;

const INTENTS = [
  ["primary", "primary-foreground"],
  ["accent", "accent-foreground"],
  ["success", "success-foreground"],
  ["warning", "warning-foreground"],
  ["destructive", "destructive-foreground"],
] as const;

function Swatch({ bg, fg }: { bg: string; fg: string }) {
  return (
    <div
      className="flex h-20 flex-col justify-between rounded-md border p-3 text-sm"
      style={{ backgroundColor: `var(--${bg})`, color: `var(--${fg})` }}
    >
      <span className="font-medium">{bg}</span>
      <span className="opacity-90">{fg}</span>
    </div>
  );
}

function ThemePanel({ theme }: { theme: "light" | "dark" }) {
  return (
    <section
      aria-labelledby={`${theme}-title`}
      className={`${theme} flex flex-col gap-8 rounded-xl bg-background p-6 text-foreground shadow-card`}
    >
      <h2 id={`${theme}-title`} className="text-xl font-semibold capitalize">
        {theme}
      </h2>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {SURFACES.map(([bg, fg]) => (
          <Swatch key={bg} bg={bg} fg={fg} />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {INTENTS.map(([bg, fg]) => (
          <Swatch key={bg} bg={bg} fg={fg} />
        ))}
        <div className="bg-brand-gradient flex h-20 items-end rounded-md p-3 text-sm font-medium">
          brand gradient
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-lg border bg-surface p-5 text-surface-foreground shadow-soft">
        <p className="text-lg font-semibold">Card</p>
        <p className="text-muted-foreground">
          Muted text on a card.{" "}
          <a className="text-primary underline underline-offset-4" href="#">
            A link
          </a>
          .
        </p>
        <label className="flex flex-col gap-1.5 text-sm">
          Input
          <input
            className="rounded-md border border-input bg-background px-3 py-2 placeholder:text-muted-foreground"
            placeholder="Placeholder text"
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="bg-brand-gradient rounded-md px-4 py-2 text-sm font-medium shadow-soft"
          >
            Primary action
          </button>
          <button
            type="button"
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Primary
          </button>
          <button
            type="button"
            className="rounded-md border border-input px-4 py-2 text-sm font-medium"
          >
            Secondary
          </button>
          <button
            type="button"
            className="rounded-md bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground"
          >
            Destructive
          </button>
        </div>
        <div
          role="progressbar"
          aria-label="Progress example"
          aria-valuenow={64}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div className="bg-brand-gradient h-full w-[64%] rounded-full" />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="h-16 rounded-lg bg-surface shadow-soft" aria-hidden />
        <div className="h-16 rounded-lg bg-surface shadow-card" aria-hidden />
        <div className="h-16 rounded-lg bg-surface shadow-overlay" aria-hidden />
      </div>
    </section>
  );
}

export default function TokensPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Design tokens</h1>
          <p className="text-muted-foreground">
            Both themes side by side. Contrast is enforced by src/components/theme/tokens.test.ts.
          </p>
        </div>
        <ThemeSwitcher
          label="Theme"
          optionLabels={{ light: "Light", dark: "Dark", system: "System" }}
        />
      </header>
      <div className="grid gap-6 lg:grid-cols-2">
        <ThemePanel theme="light" />
        <ThemePanel theme="dark" />
      </div>
    </main>
  );
}
