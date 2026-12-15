"use client";

import { Download } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FormError } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { exportMyData } from "../actions";

/** Starts an export; the page then shows the download link. */
export function ExportButton({ disabled }: { disabled: boolean }) {
  const t = useTranslations("Privacy");
  const te = useTranslations("Privacy.errors");
  const [error, setError] = useState<string>();
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-3" aria-busy={pending}>
      <FormError
        message={
          error ? (te.has(error as never) ? te(error as never) : te("unexpected")) : undefined
        }
      />
      <div>
        <Button
          type="button"
          variant="secondary"
          disabled={disabled || pending}
          onClick={() =>
            startTransition(async () => {
              setError(undefined);
              const result = await exportMyData(locale);
              if (!result.ok) setError(result.error);
            })
          }
        >
          {pending ? <Spinner aria-hidden /> : <Download aria-hidden />}
          {pending ? t("exporting") : t("export")}
        </Button>
      </div>
    </div>
  );
}
