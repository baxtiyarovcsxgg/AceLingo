"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Link } from "@/modules/i18n/navigation";
import { updatePassword } from "../actions";
import { resetLinkInvalidPath } from "../routes";
import {
  type FormErrorCode,
  minPasswordLength,
  type NewPasswordInput,
  newPasswordSchema,
} from "../schemas";
import { describedBy, Field, FormError, useErrorText } from "./form-parts";

/** The new password, twice. On success the Server Action signs out everywhere and redirects. */
export function NewPasswordForm() {
  const t = useTranslations("Auth");
  const errorText = useErrorText();
  const locale = useLocale();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<FormErrorCode>();

  const form = useForm<NewPasswordInput>({
    resolver: zodResolver(newPasswordSchema),
    mode: "onTouched",
    defaultValues: { password: "", confirm: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setFormError(undefined);
    startTransition(async () => {
      const result = await updatePassword(values, locale);
      if (result.ok) return;
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        form.setError(field as keyof NewPasswordInput, { message });
      }
      setFormError(result.error);
    });
  });

  const f = (name: string) => `${id}-${name}`;
  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4" aria-busy={pending}>
      <FormError message={errorText(formError)} />
      {formError === "recoveryExpired" ? (
        <Button asChild variant="secondary">
          <Link href={resetLinkInvalidPath}>{t("requestNewLink")}</Link>
        </Button>
      ) : null}

      <Field
        id={f("password")}
        label={t("newPassword")}
        hint={t("passwordHint", { min: minPasswordLength })}
        error={errorText(errors.password?.message)}
      >
        <Input
          id={f("password")}
          type="password"
          autoComplete="new-password"
          dir="ltr"
          {...describedBy(f("password"), errors.password?.message, true)}
          {...form.register("password")}
        />
      </Field>

      <Field
        id={f("confirm")}
        label={t("confirmPassword")}
        error={errorText(errors.confirm?.message)}
      >
        <Input
          id={f("confirm")}
          type="password"
          autoComplete="new-password"
          dir="ltr"
          {...describedBy(f("confirm"), errors.confirm?.message)}
          {...form.register("confirm")}
        />
      </Field>

      <Button type="submit" variant="brand" size="lg" disabled={pending}>
        {pending ? <Spinner aria-hidden /> : null}
        {pending ? t("submitting") : t("submitNewPassword")}
      </Button>
    </form>
  );
}
