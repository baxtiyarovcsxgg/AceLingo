"use client";

import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { FormError, selectClassName } from "@/components/patterns/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { changeLevel, changeStatus, type LanguageResult, makePrimary } from "../actions";
import type { MyLanguage } from "../languages";
import { useLanguageErrorText } from "./error-text";

/**
 * One language on the "My languages" page. Every button calls a database function that checks
 * ownership and the rules (one primary, the primary cannot be archived, the ten-language limit).
 */
export function LanguageRow({
  language,
  canRestore,
}: {
  language: MyLanguage;
  canRestore: boolean;
}) {
  const t = useTranslations("Languages");
  const errorText = useLanguageErrorText();
  const id = useId();
  const [level, setLevel] = useState(language.selfLevel?.id ?? "");
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const archived = language.status === "archived";
  const levelChanged = level !== "" && level !== (language.selfLevel?.id ?? "");

  const act = (call: () => Promise<LanguageResult>, confirmSaved = false) => {
    setError(undefined);
    setSaved(false);
    startTransition(async () => {
      const result = await call();
      if (result.ok) setSaved(confirmSaved);
      else setError(result.error);
    });
  };

  return (
    <li
      className="flex flex-col gap-4 rounded-lg border bg-surface p-4 text-surface-foreground"
      aria-labelledby={`${id}-name`}
      aria-busy={pending}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={`${id}-name`} lang={language.code} className="text-base font-semibold">
          {language.name}
        </h3>
        {language.isPrimary ? <Badge>{t("primary")}</Badge> : null}
        <Badge variant="outline">{t(`status.${language.status}`)}</Badge>
        {pending ? <Spinner aria-hidden className="size-4" /> : null}
      </div>
      <FormError message={errorText(error)} />

      {archived ? (
        <p className="text-sm text-muted-foreground">{t("archivedNote")}</p>
      ) : (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (levelChanged) act(() => changeLevel(language.id, level), true);
          }}
        >
          <div className="flex min-w-48 flex-1 flex-col gap-1.5">
            <Label htmlFor={`${id}-level`}>{t("levelLabel")}</Label>
            <select
              id={`${id}-level`}
              className={selectClassName}
              value={level}
              aria-describedby={`${id}-level-hint`}
              onChange={(event) => {
                setLevel(event.target.value);
                setSaved(false);
              }}
            >
              {language.selfLevel ? null : <option value="">{t("levelNotSet")}</option>}
              {language.levels.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <p id={`${id}-level-hint`} className="text-xs text-muted-foreground">
              {language.placementLevel
                ? t("placementValue", { level: language.placementLevel.label })
                : t("levelHint")}
            </p>
          </div>
          <Button type="submit" variant="secondary" disabled={pending || !levelChanged}>
            {t("saveLevel")}
          </Button>
        </form>
      )}
      <p role="status" className="text-sm text-success empty:hidden">
        {saved ? t("saved") : null}
      </p>

      <div className="flex flex-wrap gap-2">
        {!archived && !language.isPrimary ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={() => act(() => makePrimary(language.id))}
          >
            {t("makePrimary")}
          </Button>
        ) : null}
        {language.status === "active" ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={() => act(() => changeStatus(language.id, "paused"))}
          >
            {t("pause")}
          </Button>
        ) : null}
        {language.status === "paused" ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={() => act(() => changeStatus(language.id, "active"))}
          >
            {t("resume")}
          </Button>
        ) : null}
        {!archived && !language.isPrimary ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => act(() => changeStatus(language.id, "archived"))}
          >
            {t("archive")}
          </Button>
        ) : null}
        {archived ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={pending || !canRestore}
            onClick={() => act(() => changeStatus(language.id, "active"))}
          >
            {t("restore")}
          </Button>
        ) : null}
      </div>
      {!archived && language.isPrimary ? (
        <p className="text-xs text-muted-foreground">{t("primaryNote")}</p>
      ) : null}
    </li>
  );
}
