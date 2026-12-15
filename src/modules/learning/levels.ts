/**
 * Learner languages as the screens see them (tasks 1.19, 1.21). Status and the primary
 * language change only through database functions; these definitions mirror the database's.
 */
export const languageStatuses = ["active", "paused", "archived"] as const;
export type LanguageStatus = (typeof languageStatuses)[number];

export function isLanguageStatus(value: unknown): value is LanguageStatus {
  return typeof value === "string" && (languageStatuses as readonly string[]).includes(value);
}

/** "TOPIK_1" -> "TOPIK 1"; level codes are the same in every interface language. */
export function levelLabel(code: string) {
  return code.replaceAll("_", " ");
}

/** The most a learner keeps active or paused at once; archived languages do not count. */
export const maxLanguages = 10;

/** Primary first, then active, paused and archived, each group by name. */
export function sortLanguages<
  T extends { isPrimary: boolean; status: LanguageStatus; name: string },
>(languages: T[]): T[] {
  const rank = (item: T) => (item.isPrimary ? -1 : languageStatuses.indexOf(item.status));
  return [...languages].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** Error codes the language functions raise, mapped to `Languages.errors` keys. */
export function learningErrorCode(message: string | undefined) {
  switch (message) {
    case "language_not_available":
    case "framework_not_available":
      return "languageUnavailable";
    case "invalid_level":
      return "levelInvalid";
    case "too_many_languages":
      return "tooManyLanguages";
    case "primary_language_archived":
      return "primaryArchived";
    case "not_found":
      return "notFound";
    default:
      return "unexpected";
  }
}
