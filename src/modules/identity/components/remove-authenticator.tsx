"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { removeAuthenticator } from "../actions";
import type { FormErrorCode } from "../schemas";
import { FormError, useErrorText } from "./form-parts";

/** Removes one authenticator after a second click; removing the last one turns MFA off. */
export function RemoveAuthenticator({
  factorId,
  label,
  last,
}: {
  factorId: string;
  label: string;
  last: boolean;
}) {
  const t = useTranslations("Auth");
  const errorText = useErrorText();
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<FormErrorCode>();

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={t("mfaRemoveLabel", { name: label })}
        onClick={() => setConfirming(true)}
      >
        {t("mfaRemove")}
      </Button>
    );
  }
  return (
    <div className="flex flex-col items-end gap-2" role="group" aria-label={label}>
      <FormError message={errorText(error)} />
      <p className="text-sm">{last ? t("mfaRemoveLastWarning") : t("mfaRemoveConfirmText")}</p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await removeAuthenticator(factorId, locale);
              if (!result.ok) setError(result.error);
            })
          }
        >
          {t("mfaRemoveConfirm")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(false)}>
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}
