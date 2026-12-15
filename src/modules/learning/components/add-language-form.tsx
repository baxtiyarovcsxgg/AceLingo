"use client";

import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { describedBy, Field, FormError, selectClassName } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { addLanguage } from "../actions";
import type { LearnableLanguage } from "../languages";
import { useLanguageErrorText } from "./error-text";

/** Adds a language, optionally with the learner's own estimate of the level. */
export function AddLanguageForm({ languages }: { languages: LearnableLanguage[] }) {
  const t = useTranslations("Languages");
  const errorText = useLanguageErrorText();
  const id = useId();
  const [language, setLanguage] = useState("");
  const [level, setLevel] = useState("");
  const [error, setError] = useState<string>();
  const [fieldError, setFieldError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const selected = languages.find((item) => item.code === language);

  if (languages.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("allAdded")}</p>;
  }

  return (
    <form
      noValidate
      aria-busy={pending}
      className="flex flex-col gap-4 rounded-lg border bg-surface p-4 text-surface-foreground"
      onSubmit={(event) => {
        event.preventDefault();
        setError(undefined);
        setFieldError(undefined);
        if (!language) {
          setFieldError("languageRequired");
          return;
        }
        startTransition(async () => {
          const result = await addLanguage({ language, level });
          if (result.ok) {
            setLanguage("");
            setLevel("");
          } else if (result.error === "languageRequired") setFieldError(result.error);
          else setError(result.error);
        });
      }}
    >
      <FormError message={errorText(error)} />
      <div className="grid gap-4 sm:grid-cols-2">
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
        <Field id={`${id}-new-level`} label={t("levelOptional")}>
          <select
            id={`${id}-new-level`}
            className={selectClassName}
            value={level}
            disabled={!selected}
            onChange={(event) => setLevel(event.target.value)}
          >
            <option value="">{t("levelUnknown")}</option>
            {selected?.levels.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div>
        <Button type="submit" variant="brand" disabled={pending}>
          {pending ? <Spinner aria-hidden /> : null}
          {t("add")}
        </Button>
      </div>
    </form>
  );
}
