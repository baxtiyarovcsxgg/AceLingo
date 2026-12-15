"use client";

import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { goBackInOnboarding } from "../../actions";
import type { OnboardingStep } from "../../onboarding";

/** Translates a key from `Onboarding.errors`; unknown keys fall back to a generic message. */
export function useStepErrorText() {
  const t = useTranslations("Onboarding.errors");
  return (key: string | undefined) => {
    if (!key) return undefined;
    return t.has(key as never) ? t(key as never) : t("unexpected");
  };
}

/** Returns to the previous step; the database allows going back at any time. */
export function BackButton({ to }: { to: OnboardingStep }) {
  const t = useTranslations("Onboarding");
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="ghost"
      disabled={pending}
      onClick={() => startTransition(async () => void (await goBackInOnboarding(to)))}
    >
      <ArrowLeft aria-hidden className="rtl:rotate-180" />
      {t("back")}
    </Button>
  );
}

/** A card-like radio option: the whole card is the label. */
export function ChoiceCard({
  name,
  value,
  checked,
  onChange,
  title,
  description,
  icon,
  lang,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  lang?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-4 shadow-soft transition-colors hover:bg-muted has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={() => onChange(value)}
        className="mt-1 size-4 accent-[var(--color-primary)]"
      />
      {icon ? (
        <span aria-hidden className="mt-0.5 text-primary [&_svg]:size-5">
          {icon}
        </span>
      ) : null}
      <span className="flex flex-col gap-0.5">
        <span className="font-medium" lang={lang}>
          {title}
        </span>
        {description ? <span className="text-sm text-muted-foreground">{description}</span> : null}
      </span>
    </label>
  );
}
