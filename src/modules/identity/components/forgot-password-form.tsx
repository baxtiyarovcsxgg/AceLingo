"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { StatePanel } from "@/components/patterns/state-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Link } from "@/modules/i18n/navigation";
import { requestPasswordReset } from "../actions";
import { type ForgotPasswordInput, forgotPasswordSchema, type FormErrorCode } from "../schemas";
import { describedBy, Field, FormError, useErrorText } from "./form-parts";

/**
 * Asks for a reset link. The answer is the same whether or not the address has an account.
 */
export function ForgotPasswordForm() {
  const t = useTranslations("Auth");
  const errorText = useErrorText();
  const locale = useLocale();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<FormErrorCode>();
  const [sentTo, setSentTo] = useState<string>();

  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: "onTouched",
    defaultValues: { email: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setFormError(undefined);
    startTransition(async () => {
      const result = await requestPasswordReset(values, locale);
      if (result.ok) {
        setSentTo(values.email);
        return;
      }
      if (result.fieldErrors?.email) form.setError("email", { message: result.fieldErrors.email });
      setFormError(result.error);
    });
  });

  if (sentTo) {
    return (
      <StatePanel
        headingLevel="h2"
        icon={<MailCheck />}
        title={t("checkEmailTitle")}
        description={t("resetSentBody", { email: sentTo })}
        action={
          <Button asChild variant="link">
            <Link href="/sign-in">{t("toSignIn")}</Link>
          </Button>
        }
        aria-live="polite"
      />
    );
  }

  const emailId = `${id}-email`;
  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4" aria-busy={pending}>
      <FormError message={errorText(formError)} />
      <Field id={emailId} label={t("email")} error={errorText(errors.email?.message)}>
        <Input
          id={emailId}
          type="email"
          autoComplete="email"
          inputMode="email"
          dir="ltr"
          {...describedBy(emailId, errors.email?.message)}
          {...form.register("email")}
        />
      </Field>
      <Button type="submit" variant="brand" size="lg" disabled={pending}>
        {pending ? <Spinner aria-hidden /> : null}
        {pending ? t("submitting") : t("submitResetRequest")}
      </Button>
      <p className="text-center text-sm">
        <Link
          href="/sign-in"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("backToSignIn")}
        </Link>
      </p>
    </form>
  );
}
