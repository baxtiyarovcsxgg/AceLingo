"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FormError } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cancelAccountDeletion } from "../actions";

export function CancelDeletionButton() {
  const t = useTranslations("Privacy.deletion");
  const te = useTranslations("Privacy.deletion.errors");
  const [error, setError] = useState<string>();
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
          variant="brand"
          size="lg"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(undefined);
              const result = await cancelAccountDeletion();
              if (!result.ok) setError(result.error);
            })
          }
        >
          {pending ? <Spinner aria-hidden /> : null}
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}
