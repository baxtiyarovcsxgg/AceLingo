"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Link } from "@/modules/i18n/navigation";
import { signIn } from "../actions";
import { type FormErrorCode, type SignInInput, signInSchema } from "../schemas";
import { describedBy, Field, FormError, useErrorText } from "./form-parts";
import { ResendConfirmation } from "./resend-confirmation";

/** Email and password sign-in. On success the Server Action redirects to the dashboard. */
export function SignInForm() {
  const t = useTranslations("Auth");
  const errorText = useErrorText();
  const locale = useLocale();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<FormErrorCode>();

  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    mode: "onTouched",
    defaultValues: { email: "", password: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setFormError(undefined);
    startTransition(async () => {
      const result = await signIn(values, locale);
      if (result.ok) return;
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        form.setError(field as keyof SignInInput, { message });
      }
      setFormError(result.error);
      if (result.error === "invalidCredentials") form.resetField("password");
    });
  });

  const f = (name: string) => `${id}-${name}`;
  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4" aria-busy={pending}>
      <FormError message={errorText(formError)} />
      {formError === "emailNotConfirmed" ? (
        <ResendConfirmation email={form.getValues("email").trim().toLowerCase()} />
      ) : null}

      <Field id={f("email")} label={t("email")} error={errorText(errors.email?.message)}>
        <Input
          id={f("email")}
          type="email"
          autoComplete="email"
          inputMode="email"
          dir="ltr"
          {...describedBy(f("email"), errors.email?.message)}
          {...form.register("email")}
        />
      </Field>

      <Field id={f("password")} label={t("password")} error={errorText(errors.password?.message)}>
        <Input
          id={f("password")}
          type="password"
          autoComplete="current-password"
          dir="ltr"
          {...describedBy(f("password"), errors.password?.message)}
          {...form.register("password")}
        />
      </Field>
      <p className="-mt-2 text-end text-sm">
        <Link
          href="/forgot-password"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("forgotPassword")}
        </Link>
      </p>

      <Button type="submit" variant="brand" size="lg" disabled={pending}>
        {pending ? <Spinner aria-hidden /> : null}
        {pending ? t("submitting") : t("submitSignIn")}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        {t("noAccount")}{" "}
        <Link
          href="/sign-up"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("toSignUp")}
        </Link>
      </p>
    </form>
  );
}
