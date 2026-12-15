"use client";

import { useTranslations } from "next-intl";
import { maxLanguages } from "../levels";

/** Translates a key from `Languages.errors`; unknown keys fall back to a generic message. */
export function useLanguageErrorText() {
  const t = useTranslations("Languages.errors");
  return (key: string | undefined) => {
    if (!key) return undefined;
    if (key === "tooManyLanguages") return t("tooManyLanguages", { max: maxLanguages });
    return t.has(key as never) ? t(key as never) : t("unexpected");
  };
}
