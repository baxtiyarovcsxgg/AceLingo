"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useId, useMemo, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { describedBy, Field, FormError, selectClassName } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { countryOptions } from "@/modules/identity";
import { createOrganization } from "../actions";
import {
  type CreateOrganizationInput,
  createOrganizationSchema,
  creatableOrgTypes,
  suggestSlug,
} from "../schemas";

type DoneResult = { ok: true } | { ok: false; error?: string };

/**
 * Creates a school, language school or company. The address is suggested from the name until
 * the user edits it. After the database creates it, `onCreated` continues (for onboarding,
 * it finishes the flow and opens the dashboard).
 */
export function CreateOrganizationForm({
  defaultCountry,
  onCreated,
}: {
  defaultCountry: string;
  onCreated: (locale: string) => Promise<DoneResult>;
}) {
  const t = useTranslations("Organizations");
  const locale = useLocale();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string>();
  const [slugEdited, setSlugEdited] = useState(false);
  const countries = useMemo(() => countryOptions(locale), [locale]);
  const errorText = (key?: string) =>
    key
      ? t.has(`errors.${key}` as never)
        ? t(`errors.${key}` as never)
        : t("errors.unexpected")
      : undefined;

  const form = useForm<CreateOrganizationInput>({
    resolver: zodResolver(createOrganizationSchema),
    mode: "onTouched",
    defaultValues: { name: "", slug: "", type: "school", country: defaultCountry },
  });
  const { errors } = form.formState;
  const name = form.register("name", {
    onChange: (event: { target: { value: string } }) => {
      if (!slugEdited) form.setValue("slug", suggestSlug(event.target.value));
    },
  });
  const slug = form.register("slug", { onChange: () => setSlugEdited(true) });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(undefined);
    startTransition(async () => {
      const result = await createOrganization(values);
      if (!result.ok) {
        for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
          form.setError(field as keyof CreateOrganizationInput, { message });
        }
        setFormError(result.error);
        return;
      }
      const done = await onCreated(locale);
      if (!done.ok) setFormError(done.error);
    });
  });

  const f = (field: string) => `${id}-${field}`;
  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4" aria-busy={pending}>
      <FormError message={errorText(formError)} />
      <Field id={f("name")} label={t("name")} error={errorText(errors.name?.message)}>
        <Input
          id={f("name")}
          autoComplete="organization"
          {...describedBy(f("name"), errors.name?.message)}
          {...name}
        />
      </Field>
      <Field
        id={f("slug")}
        label={t("slug")}
        hint={t("slugHint")}
        error={errorText(errors.slug?.message)}
      >
        <Input
          id={f("slug")}
          dir="ltr"
          autoCapitalize="none"
          spellCheck={false}
          {...describedBy(f("slug"), errors.slug?.message, true)}
          {...slug}
        />
      </Field>
      <Field id={f("type")} label={t("type")} error={errorText(errors.type?.message)}>
        <select
          id={f("type")}
          className={selectClassName}
          {...describedBy(f("type"), errors.type?.message)}
          {...form.register("type")}
        >
          {creatableOrgTypes.map((type) => (
            <option key={type} value={type}>
              {t(`types.${type}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field id={f("country")} label={t("country")} error={errorText(errors.country?.message)}>
        <select
          id={f("country")}
          className={selectClassName}
          {...describedBy(f("country"), errors.country?.message)}
          {...form.register("country")}
        >
          {countries.map((country) => (
            <option key={country.code} value={country.code}>
              {country.name}
            </option>
          ))}
        </select>
      </Field>
      <Button type="submit" variant="brand" size="lg" disabled={pending}>
        {pending ? <Spinner aria-hidden /> : null}
        {pending ? t("creating") : t("create")}
      </Button>
    </form>
  );
}
