"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { verifyMfaCode } from "../actions";
import type { FormErrorCode } from "../schemas";
import { describedBy, Field, FormError, selectClassName, useErrorText } from "./form-parts";

/**
 * Asks for a code from one of the user's authenticators. With two (main and backup) the user
 * picks which one they have at hand. On success the Server Action continues to the target.
 */
export function MfaChallengeForm({
  factors,
  target,
}: {
  factors: { id: string; label: string }[];
  target?: string;
}) {
  const t = useTranslations("Auth");
  const errorText = useErrorText();
  const locale = useLocale();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<FormErrorCode>();
  const [fieldError, setFieldError] = useState<string>();

  function submit(form: FormData) {
    setFormError(undefined);
    setFieldError(undefined);
    startTransition(async () => {
      const result = await verifyMfaCode(
        {
          factorId: String(form.get("factorId") ?? factors[0]?.id ?? ""),
          code: String(form.get("code") ?? ""),
        },
        target,
        locale,
      );
      if (result.ok) return;
      setFieldError(result.fieldErrors?.code);
      setFormError(result.error);
    });
  }

  const codeId = `${id}-code`;
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault();
        submit(new FormData(event.currentTarget));
      }}
    >
      <FormError message={errorText(formError)} />
      {factors.length > 1 ? (
        <Field id={`${id}-factor`} label={t("mfaWhichApp")}>
          <select id={`${id}-factor`} name="factorId" className={selectClassName}>
            {factors.map((factor) => (
              <option key={factor.id} value={factor.id}>
                {factor.label}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field id={codeId} label={t("mfaCode")} hint={t("mfaCodeHint")} error={errorText(fieldError)}>
        <Input
          id={codeId}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          dir="ltr"
          autoFocus
          {...describedBy(codeId, fieldError, true)}
        />
      </Field>
      <Button type="submit" variant="brand" size="lg" disabled={pending}>
        {pending ? <Spinner aria-hidden /> : null}
        {pending ? t("submitting") : t("mfaVerify")}
      </Button>
    </form>
  );
}
