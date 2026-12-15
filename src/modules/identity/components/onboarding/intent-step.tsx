"use client";

import { BookOpen, GraduationCap, School } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FormError } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { chooseOnboardingIntent } from "../../actions";
import { type OnboardingIntent, onboardingIntents } from "../../onboarding";
import { BackButton, ChoiceCard, useStepErrorText } from "./step-parts";

const icons = { learn: <BookOpen />, teach: <GraduationCap />, school: <School /> } as const;

/** Step 2: what the person came for. It decides the role-specific step. */
export function IntentStep({ current }: { current: OnboardingIntent | null }) {
  const t = useTranslations("Onboarding");
  const errorText = useStepErrorText();
  const [value, setValue] = useState<string>(current ?? "");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-5"
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          setError(undefined);
          const result = await chooseOnboardingIntent(value);
          if (!result.ok) setError(result.error);
        });
      }}
    >
      <FormError message={errorText(error)} />
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{t("intentTitle")}</legend>
        {onboardingIntents.map((intent) => (
          <ChoiceCard
            key={intent}
            name="intent"
            value={intent}
            checked={value === intent}
            onChange={setValue}
            icon={icons[intent]}
            title={t(`intents.${intent}.title`)}
            description={t(`intents.${intent}.body`)}
          />
        ))}
      </fieldset>
      <div className="flex flex-wrap-reverse items-center justify-between gap-3">
        <BackButton to="locale" />
        <Button type="submit" variant="brand" size="lg" disabled={pending || !value}>
          {pending ? <Spinner aria-hidden /> : null}
          {t("continue")}
        </Button>
      </div>
    </form>
  );
}
