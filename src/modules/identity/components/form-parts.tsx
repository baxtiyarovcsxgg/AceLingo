"use client";

import { useTranslations } from "next-intl";
import { minPasswordLength } from "../schemas";

/** Translates a message key from `Auth.errors`; unknown keys fall back to a generic message. */
export function useErrorText() {
  const t = useTranslations("Auth.errors");
  return (key: string | undefined) => {
    if (!key) return undefined;
    return t.has(key as never)
      ? t(key as never, { min: minPasswordLength } as never)
      : t("unexpected");
  };
}

export { describedBy, Field, FormError, selectClassName } from "@/components/patterns/form-field";
