import { describe, expect, it } from "vitest";
import {
  createOrganizationErrorCode,
  createOrganizationSchema,
  slugPattern,
  suggestSlug,
} from "./schemas";

describe("suggestSlug", () => {
  it("turns a name into a valid web address", () => {
    expect(suggestSlug("Tashkent School №1")).toBe("tashkent-school-no1");
    expect(suggestSlug("  Café Lingua!  ")).toBe("cafe-lingua");
    expect(slugPattern.test(suggestSlug("Tashkent School №1"))).toBe(true);
  });

  it("stays within 48 characters without a trailing hyphen", () => {
    const slug = suggestSlug(`${"a".repeat(47)} b`);
    expect(slug.length).toBeLessThanOrEqual(48);
    expect(slug.endsWith("-")).toBe(false);
  });

  it("returns nothing for names without Latin letters or digits", () => {
    expect(suggestSlug("Мактаб")).toBe("");
  });
});

describe("createOrganizationSchema", () => {
  it("accepts the four creatable types and normalises the slug", () => {
    const parsed = createOrganizationSchema.parse({
      name: " School ",
      slug: "My-School",
      type: "language_school",
      country: "UZ",
    });
    expect(parsed).toEqual({
      name: "School",
      slug: "my-school",
      type: "language_school",
      country: "UZ",
    });
  });

  it("never accepts the personal type, which the app creates itself", () => {
    expect(
      createOrganizationSchema.safeParse({
        name: "x",
        slug: "abc",
        type: "personal",
        country: "UZ",
      }).success,
    ).toBe(false);
  });

  it("maps database refusals to message keys", () => {
    expect(createOrganizationErrorCode("slug_taken")).toBe("slugTaken");
    expect(createOrganizationErrorCode("country_not_reviewed")).toBe("countryNotReviewed");
    expect(createOrganizationErrorCode("new row violates check", "23514")).toBe("slugInvalid");
    expect(createOrganizationErrorCode("boom")).toBe("unexpected");
  });
});
