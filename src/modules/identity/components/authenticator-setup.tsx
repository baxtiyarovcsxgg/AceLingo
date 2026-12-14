"use client";

import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  type AuthenticatorSetup as Setup,
  confirmAuthenticatorSetup,
  startAuthenticatorSetup,
} from "../actions";
import type { FormErrorCode } from "../schemas";
import { describedBy, Field, FormError, useErrorText } from "./form-parts";

/**
 * Adds an authenticator app: shows a QR code and the secret for manual entry, then asks for
 * the first code. Until that code is confirmed nothing changes for the account.
 */
export function AuthenticatorSetup({ backup }: { backup: boolean }) {
  const t = useTranslations("Auth");
  const errorText = useErrorText();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [setup, setSetup] = useState<Setup>();
  const [formError, setFormError] = useState<FormErrorCode>();
  const [fieldError, setFieldError] = useState<string>();

  function start() {
    setFormError(undefined);
    startTransition(async () => {
      const result = await startAuthenticatorSetup();
      if (result.ok) setSetup(result.setup);
      else setFormError(result.error);
    });
  }

  function confirm(form: FormData) {
    if (!setup) return;
    setFormError(undefined);
    setFieldError(undefined);
    startTransition(async () => {
      const result = await confirmAuthenticatorSetup({
        factorId: setup.factorId,
        code: String(form.get("code") ?? ""),
      });
      if (result.ok) {
        setSetup(undefined);
        return;
      }
      setFieldError(result.fieldErrors?.code);
      setFormError(result.error);
    });
  }

  if (!setup) {
    return (
      <div className="flex flex-col items-start gap-3">
        <FormError message={errorText(formError)} />
        <Button
          type="button"
          variant={backup ? "secondary" : "brand"}
          disabled={pending}
          onClick={start}
        >
          {pending ? <Spinner aria-hidden /> : null}
          {backup ? t("mfaAddBackup") : t("mfaAdd")}
        </Button>
      </div>
    );
  }

  const codeId = `${id}-code`;
  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-lg border p-4"
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault();
        confirm(new FormData(event.currentTarget));
      }}
    >
      <FormError message={errorText(formError)} />
      <ol className="flex list-decimal flex-col gap-3 ps-5 text-sm">
        <li>{t("mfaStepScan")}</li>
      </ol>
      {/* A data URL from Supabase Auth: next/image would add nothing for an inline SVG. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={setup.qrCode}
        alt={t("mfaQrAlt")}
        width={176}
        height={176}
        className="size-44 rounded-md bg-white p-2"
      />
      <p className="text-sm text-muted-foreground">
        {t("mfaManualEntry")}{" "}
        <code dir="ltr" data-testid="totp-secret" className="font-mono break-all text-foreground">
          {setup.secret}
        </code>
      </p>
      <ol start={2} className="flex list-decimal flex-col gap-3 ps-5 text-sm">
        <li>{t("mfaStepCode")}</li>
      </ol>
      <Field id={codeId} label={t("mfaCode")} hint={t("mfaCodeHint")} error={errorText(fieldError)}>
        <Input
          id={codeId}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          dir="ltr"
          {...describedBy(codeId, fieldError, true)}
        />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="brand" disabled={pending}>
          {pending ? <Spinner aria-hidden /> : null}
          {t("mfaConfirm")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={pending}
          onClick={() => setSetup(undefined)}
        >
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
