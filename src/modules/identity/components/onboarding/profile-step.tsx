"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { describedBy, Field, FormError, selectClassName } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { saveOnboardingProfile } from "../../actions";
import {
  dailyGoalOptions,
  type ProfileData,
  type ProfileInput,
  profileSchema,
} from "../../onboarding";
import { BackButton, useStepErrorText } from "./step-parts";

/** Step 3: the name other people see and a daily goal. The time zone comes from the browser. */
export function ProfileStep({
  defaults,
}: {
  defaults: { displayName: string; dailyGoalMinutes: number };
}) {
  const t = useTranslations("Onboarding");
  const errorText = useStepErrorText();
  const id = useId();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const form = useForm<ProfileInput, unknown, ProfileData>({
    resolver: zodResolver(profileSchema),
    mode: "onTouched",
    defaultValues: {
      displayName: defaults.displayName,
      dailyGoalMinutes: String(
        (dailyGoalOptions as readonly number[]).includes(defaults.dailyGoalMinutes)
          ? defaults.dailyGoalMinutes
          : 15,
      ),
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(() => {
    setError(undefined);
    startTransition(async () => {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const result = await saveOnboardingProfile({ ...form.getValues(), timezone });
      if (result.ok) return;
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        form.setError(field as keyof ProfileInput, { message });
      }
      setError(result.error);
    });
  });

  const f = (field: string) => `${id}-${field}`;
  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5" aria-busy={pending}>
      <FormError message={errorText(error)} />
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
      <Field
        id={f("goal")}
        label={t("dailyGoal")}
        hint={t("dailyGoalHint")}
        error={errorText(errors.dailyGoalMinutes?.message)}
      >
        <select
          id={f("goal")}
          className={selectClassName}
          {...describedBy(f("goal"), errors.dailyGoalMinutes?.message, true)}
          {...form.register("dailyGoalMinutes")}
        >
          {dailyGoalOptions.map((minutes) => (
            <option key={minutes} value={minutes}>
              {t("minutesPerDay", { minutes })}
            </option>
          ))}
        </select>
      </Field>
      <div className="flex flex-wrap-reverse items-center justify-between gap-3">
        <BackButton to="intent" />
        <Button type="submit" variant="brand" size="lg" disabled={pending}>
          {pending ? <Spinner aria-hidden /> : null}
          {t("continue")}
        </Button>
      </div>
    </form>
  );
}
