"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FormError } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { enabledLocales, interfaceLocales } from "@/modules/i18n";
import { chooseInterfaceLocale } from "../../actions";
import { ChoiceCard, useStepErrorText } from "./step-parts";

/** Step 1: the interface language, each option written in its own language. */
export function LocaleStep() {
  const t = useTranslations("Onboarding");
  const errorText = useStepErrorText();
  const current = useLocale();
  const [value, setValue] = useState<string>(current);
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
          const result = await chooseInterfaceLocale(value);
          if (!result.ok) setError(result.error);
        });
      }}
    >
      <FormError message={errorText(error)} />
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="sr-only">{t("localeTitle")}</legend>
        {enabledLocales.map((code) => (
          <ChoiceCard
            key={code}
            name="locale"
            value={code}
            lang={code}
            checked={value === code}
            onChange={setValue}
            title={interfaceLocales[code].nativeName}
          />
        ))}
      </fieldset>
      <Button type="submit" variant="brand" size="lg" disabled={pending}>
        {pending ? <Spinner aria-hidden /> : null}
        {t("continue")}
      </Button>
    </form>
  );
}
