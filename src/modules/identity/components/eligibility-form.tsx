"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { completeEligibility } from "../actions";
import {
  type DeclarationData,
  type DeclarationInput,
  declarationSchema,
  type FormErrorCode,
} from "../schemas";
import { DeclarationFields } from "./declaration-fields";
import { FormError, useErrorText } from "./form-parts";

/**
 * The eligibility step for accounts created by Google sign-in: the same declaration as email
 * sign-up. The database decides; on success the Server Action opens the dashboard.
 */
export function EligibilityForm({ currentYear }: { currentYear: number }) {
  const t = useTranslations("Auth");
  const errorText = useErrorText();
  const locale = useLocale();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<FormErrorCode>();

  const form = useForm<DeclarationInput, unknown, DeclarationData>({
    resolver: zodResolver(declarationSchema),
    mode: "onTouched",
    defaultValues: {
      residenceCountry: "",
      birthYear: "",
      birthMonth: "",
      termsAccepted: false as unknown as true,
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(() => {
    setFormError(undefined);
    startTransition(async () => {
      const result = await completeEligibility(form.getValues(), locale);
      if (result.ok) return;
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        form.setError(field as keyof DeclarationInput, { message });
      }
      setFormError(result.error);
    });
  });

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4" aria-busy={pending}>
      <FormError message={errorText(formError)} />
      <DeclarationFields
        idPrefix={id}
        currentYear={currentYear}
        register={(name) => form.register(name)}
        errors={errors}
      />
      <Button type="submit" variant="brand" size="lg" disabled={pending}>
        {pending ? <Spinner aria-hidden /> : null}
        {pending ? t("submitting") : t("submitEligibility")}
      </Button>
    </form>
  );
}
