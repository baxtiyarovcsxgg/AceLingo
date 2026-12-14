"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resendConfirmation } from "../actions";
import type { FormErrorCode } from "../schemas";
import { describedBy, Field, FormError, useErrorText } from "./form-parts";

/**
 * Sends a fresh confirmation link. With a known `email` it is a single button; without one it
 * asks for the address. The answer never says whether an account exists.
 */
export function ResendConfirmation({ email }: { email?: string }) {
  const t = useTranslations("Auth");
  const errorText = useErrorText();
  const locale = useLocale();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<FormErrorCode>();
  const [fieldError, setFieldError] = useState<string>();

  function send(address: string) {
    setError(undefined);
    setFieldError(undefined);
    startTransition(async () => {
      const result = await resendConfirmation({ email: address }, locale);
      if (result.ok) setSent(true);
      else {
        setError(result.error);
        setFieldError(result.fieldErrors?.email);
      }
    });
  }

  if (sent) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t("resent")}
      </p>
    );
  }

  if (email) {
    return (
      <div className="flex flex-col items-center gap-3">
        <FormError message={errorText(error)} />
        <Button type="button" variant="secondary" disabled={pending} onClick={() => send(email)}>
          {t("resend")}
        </Button>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="flex w-full flex-col gap-3 text-start"
      onSubmit={(event) => {
        event.preventDefault();
        send(String(new FormData(event.currentTarget).get("email") ?? ""));
      }}
    >
      <FormError message={errorText(error)} />
      <Field id={`${id}-email`} label={t("email")} error={errorText(fieldError)}>
        <Input
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="email"
          dir="ltr"
          {...describedBy(`${id}-email`, fieldError)}
        />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>
        {t("resend")}
      </Button>
    </form>
  );
}
