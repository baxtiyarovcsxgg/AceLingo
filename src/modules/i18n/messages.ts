/** Message catalogs: English is the source; other locales override it key by key. */

export type Messages = { [key: string]: string | Messages };

/** Deep-merges `override` onto `base`, so any key missing from `override` keeps its base value. */
export function withFallback(base: Messages, override: Messages): Messages {
  const result: Messages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const baseValue = base[key];
    result[key] =
      typeof value === "object" && typeof baseValue === "object"
        ? withFallback(baseValue, value)
        : value;
  }
  return result;
}

/** Dotted paths of every leaf message, e.g. "Home.tagline". */
export function messageKeys(messages: Messages, prefix = ""): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === "string" ? [`${prefix}${key}`] : messageKeys(value, `${prefix}${key}.`),
  );
}
