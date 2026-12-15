"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { describedBy, Field, FormError, selectClassName } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { LearnableLanguage } from "../../account";
import { addFirstLanguage } from "../../actions";
import { levelLabel } from "../../onboarding";
import { useStepErrorText } from "./step-parts";

/**
 * Learner path: the first language and, if the learner wants, their own estimate of the level.
 * The estimate is recorded as self-assessed; a placement test can replace it later.
 */
export function FirstLanguageStep({ languages }: { languages: LearnableLanguage[] }) {
  const t = useTranslations("Onboarding");
  const errorText = useStepErrorText();
  const locale = useLocale();
  const id = useId();
  const [language, setLanguage] = useState("");
  const [level, setLevel] = useState("");
  const [error, setError] = useState<string>();
  const [fieldError, setFieldError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const selected = languages.find((item) => item.code === language);

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault();
        setError(undefined);
        setFieldError(undefined);
        if (!language) {
          setFieldError("languageRequired");
          return;
        }
        startTransition(async () => {
          const result = await addFirstLanguage({ language, level }, locale);
          if (result.ok) return;
          setFieldError(result.fieldErrors?.language);
          setError(result.error);
        });
      }}
    >
      <FormError message={errorText(error)} />
      <Field id={`${id}-language`} label={t("languageLabel")} error={errorText(fieldError)}>
        <select
          id={`${id}-language`}
          className={selectClassName}
          value={language}
          onChange={(event) => {
            setLanguage(event.target.value);
            setLevel("");
          }}
          {...describedBy(`${id}-language`, fieldError)}
        >
          <option value="">{t("languagePlaceholder")}</option>
          {languages.map((item) => (
            <option key={item.code} value={item.code} lang={item.code}>
              {item.nativeName}
            </option>
          ))}
        </select>
      </Field>
      <Field id={`${id}-level`} label={t("levelLabel")} hint={t("levelHint")}>
        <select
          id={`${id}-level`}
          className={selectClassName}
          value={level}
          disabled={!selected}
          onChange={(event) => setLevel(event.target.value)}
          {...describedBy(`${id}-level`, undefined, true)}
        >
          <option value="">{t("levelUnknown")}</option>
          {selected?.levels.map((item) => (
            <option key={item.id} value={item.id}>
              {levelLabel(item.code)}
            </option>
          ))}
        </select>
      </Field>
      <Button type="submit" variant="brand" size="lg" disabled={pending}>
        {pending ? <Spinner aria-hidden /> : null}
        {t("finish")}
      </Button>
    </form>
  );
}
