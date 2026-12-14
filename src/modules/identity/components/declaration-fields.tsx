"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import type { FieldErrors, UseFormRegisterReturn } from "react-hook-form";
import { countryOptions } from "../countries";
import { birthYearRange, type DeclarationInput } from "../schemas";
import { describedBy, Field, selectClassName, useErrorText } from "./form-parts";

/**
 * Country of residence, month and year of birth, and the terms: the age-gate declaration,
 * shared by email sign-up and the eligibility step after Google sign-in.
 */
export function DeclarationFields({
  idPrefix,
  currentYear,
  register,
  errors,
}: {
  idPrefix: string;
  currentYear: number;
  register: (name: keyof DeclarationInput) => UseFormRegisterReturn;
  errors: FieldErrors<DeclarationInput>;
}) {
  const t = useTranslations("Auth");
  const errorText = useErrorText();
  const locale = useLocale();
  const f = (name: string) => `${idPrefix}-${name}`;

  const countries = useMemo(() => countryOptions(locale), [locale]);
  const months = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" });
    return Array.from({ length: 12 }, (_, i) => format.format(Date.UTC(2000, i, 1)));
  }, [locale]);
  const years = useMemo(() => {
    const { earliest, latest } = birthYearRange(currentYear);
    return Array.from({ length: latest - earliest + 1 }, (_, i) => latest - i);
  }, [currentYear]);

  return (
    <>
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
          {...register("residenceCountry")}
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
            {...register("birthMonth")}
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
            {...register("birthYear")}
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
            {...register("termsAccepted")}
          />
          <span>{t("terms")}</span>
        </label>
        {errors.termsAccepted ? (
          <p id={`${f("terms")}-error`} className="text-xs text-destructive">
            {errorText(errors.termsAccepted.message)}
          </p>
        ) : null}
      </div>
    </>
  );
}
