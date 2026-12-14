"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useMemo, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { StatePanel } from "@/components/patterns/state-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Link } from "@/modules/i18n/navigation";
import { signUp } from "../actions";
import { countryOptions } from "../countries";
import {
  birthYearRange,
  type FormErrorCode,
  minPasswordLength,
  type SignUpData,
  type SignUpInput,
  signUpSchema,
} from "../schemas";
import { describedBy, Field, FormError, selectClassName, useErrorText } from "./form-parts";
import { ResendConfirmation } from "./resend-confirmation";

/**
 * Email sign-up. The browser validates for quick feedback; the Server Action validates again,
 * and the database decides eligibility from the declared country and birth month.
 */
export function SignUpForm({ currentYear }: { currentYear: number }) {
  const t = useTranslations("Auth");
  const errorText = useErrorText();
  const locale = useLocale();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<FormErrorCode>();
  const [sentTo, setSentTo] = useState<string>();

  const form = useForm<SignUpInput, unknown, SignUpData>({
    resolver: zodResolver(signUpSchema),
    mode: "onTouched",
    defaultValues: {
      displayName: "",
      email: "",
      password: "",
      residenceCountry: "",
      birthYear: "",
      birthMonth: "",
      termsAccepted: false as unknown as true,
    },
  });
  const { errors } = form.formState;

  const countries = useMemo(() => countryOptions(locale), [locale]);
  const months = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" });
    return Array.from({ length: 12 }, (_, i) => format.format(Date.UTC(2000, i, 1)));
  }, [locale]);
  const years = useMemo(() => {
    const { earliest, latest } = birthYearRange(currentYear);
    return Array.from({ length: latest - earliest + 1 }, (_, i) => latest - i);
  }, [currentYear]);

  const onSubmit = form.handleSubmit(() => {
    setFormError(undefined);
    const values = form.getValues();
    startTransition(async () => {
      const result = await signUp(values, locale);
      if (result.ok) {
        setSentTo(values.email.trim().toLowerCase());
        return;
      }
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        form.setError(field as keyof SignUpInput, { message });
      }
      setFormError(result.error);
    });
  });

  if (sentTo) {
    return (
      <StatePanel
        headingLevel="h1"
        icon={<MailCheck />}
        title={t("checkEmailTitle")}
        description={t("checkEmailBody", { email: sentTo })}
        action={<ResendConfirmation email={sentTo} />}
        aria-live="polite"
      />
    );
  }

  const f = (name: string) => `${id}-${name}`;
  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4" aria-busy={pending}>
      <FormError message={errorText(formError)} />

      <Field
        id={f("name")}
        label={t("displayName")}
        hint={t("displayNameHint")}
        error={errorText(errors.displayName?.message)}
      >
        <Input
          id={f("name")}
          autoComplete="nickname"
          {...describedBy(f("name"), errors.displayName?.message, true)}
          {...form.register("displayName")}
        />
      </Field>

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

      <Field
        id={f("password")}
        label={t("password")}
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
        id={f("country")}
        label={t("country")}
        error={errorText(errors.residenceCountry?.message)}
      >
        <select
          id={f("country")}
          className={selectClassName}
          autoComplete="country"
          {...describedBy(f("country"), errors.residenceCountry?.message)}
          {...form.register("residenceCountry")}
        >
          <option value="">{t("countryPlaceholder")}</option>
          {countries.map((country) => (
            <option key={country.code} value={country.code}>
              {country.name}
            </option>
          ))}
        </select>
      </Field>

      <fieldset
        className="flex flex-col gap-1.5"
        aria-describedby={
          errors.birthYear || errors.birthMonth ? f("birth-error") : f("birth-hint")
        }
      >
        <legend className="mb-1.5 text-sm leading-none font-medium">{t("birthMonth")}</legend>
        <div className="grid grid-cols-2 gap-3">
          <select
            aria-label={t("month")}
            className={selectClassName}
            aria-invalid={errors.birthMonth || errors.birthYear ? true : undefined}
            {...form.register("birthMonth")}
          >
            <option value="">{t("month")}</option>
            {months.map((name, i) => (
              <option key={name} value={String(i + 1)}>
                {name}
              </option>
            ))}
          </select>
          <select
            aria-label={t("year")}
            className={selectClassName}
            aria-invalid={errors.birthMonth || errors.birthYear ? true : undefined}
            {...form.register("birthYear")}
          >
            <option value="">{t("year")}</option>
            {years.map((year) => (
              <option key={year} value={String(year)}>
                {year}
              </option>
            ))}
          </select>
        </div>
        {errors.birthYear || errors.birthMonth ? (
          <p id={f("birth-error")} className="text-xs text-destructive">
            {errorText(errors.birthYear?.message ?? errors.birthMonth?.message)}
          </p>
        ) : (
          <p id={f("birth-hint")} className="text-xs text-muted-foreground">
            {t("birthMonthHint")}
          </p>
        )}
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label className="flex items-start gap-2 text-sm" htmlFor={f("terms")}>
          <input
            id={f("terms")}
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            {...describedBy(f("terms"), errors.termsAccepted?.message)}
            {...form.register("termsAccepted")}
          />
          <span>{t("terms")}</span>
        </label>
        {errors.termsAccepted ? (
          <p id={`${f("terms")}-error`} className="text-xs text-destructive">
            {errorText(errors.termsAccepted.message)}
          </p>
        ) : null}
      </div>

      <Button type="submit" variant="brand" size="lg" disabled={pending}>
        {pending ? <Spinner aria-hidden /> : null}
        {pending ? t("submitting") : t("submitSignUp")}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        {t("haveAccount")}{" "}
        <Link
          href="/sign-in"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("toSignIn")}
        </Link>
      </p>
    </form>
  );
}
