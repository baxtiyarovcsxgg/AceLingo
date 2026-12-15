"use client";

import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useState, useTransition } from "react";
import { FormError } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { startTeachingOnMyOwn } from "../actions";

type DoneResult = { ok: true } | { ok: false; error?: string };

/**
 * One primary action that optionally prepares something first: opens the personal teaching
 * space (`prepare="personal"`) or just continues, then calls `onDone`.
 */
export function ContinueButton({
  prepare,
  label,
  onDone,
  icon,
}: {
  prepare?: "personal";
  label: string;
  onDone: (locale: string) => Promise<DoneResult>;
  icon?: ReactNode;
}) {
  const t = useTranslations("Organizations");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  return (
    <div className="flex flex-col gap-3">
      <FormError
        message={
          error
            ? t.has(`errors.${error}` as never)
              ? t(`errors.${error}` as never)
              : t("errors.unexpected")
            : undefined
        }
      />
      <Button
        type="button"
        variant="brand"
        size="lg"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(undefined);
            if (prepare === "personal") {
              const result = await startTeachingOnMyOwn();
              if (!result.ok) {
                setError(result.error);
                return;
              }
            }
            const done = await onDone(locale);
            if (!done.ok) setError(done.error);
          })
        }
      >
        {pending ? <Spinner aria-hidden /> : icon}
        {label}
      </Button>
    </div>
  );
}
