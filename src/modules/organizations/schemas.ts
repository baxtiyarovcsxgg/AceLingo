import { z } from "zod";
import { isCountryCode } from "@/modules/identity";

/** Organization types a user can create; personal organizations are made by the app. */
export const creatableOrgTypes = ["school", "language_school", "company", "other"] as const;
export type CreatableOrgType = (typeof creatableOrgTypes)[number];

export const slugPattern = /^[a-z0-9-]{3,48}$/;

/** Messages are keys under `Organizations.errors`. Mirrors the database checks. */
export const createOrganizationSchema = z.object({
  name: z.string().trim().min(1, "nameRequired").max(120, "nameTooLong"),
  slug: z.string().trim().toLowerCase().regex(slugPattern, "slugInvalid"),
  type: z.enum(creatableOrgTypes, "typeRequired"),
  country: z.string().refine(isCountryCode, "countryRequired"),
});
export type CreateOrganizationInput = z.input<typeof createOrganizationSchema>;

/** "Tashkent School №1" -> "tashkent-school-1": a suggestion the user can edit. */
export function suggestSlug(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
}

/** Database refusals of create_organization, as `Organizations.errors` keys. */
export function createOrganizationErrorCode(message: string | undefined, code?: string) {
  switch (message) {
    case "slug_taken":
      return "slugTaken";
    case "country_not_reviewed":
      return "countryNotReviewed";
    case "rate_limited":
      return "rateLimited";
    case "not_eligible":
      return "notEligible";
    default:
      return code === "23514" ? "slugInvalid" : "unexpected";
  }
}
