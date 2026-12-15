import { describe, expect, it } from "vitest";
import { type AgeRuleRow, launchGateProblems, parseCountries } from "../../scripts/launch-gate.mjs";

const reviewed: AgeRuleRow = {
  country_code: "UZ",
  reviewed_by: "Law firm, named lawyer",
  source_ref: "docs/adr/00xx-uzbekistan-legal-opinion.md",
  next_review_due: "2027-06-01",
  is_placeholder: false,
};
const today = "2026-12-15";

describe("launch gate", () => {
  it("passes with a reviewed, current rule for every launch country", () => {
    expect(launchGateProblems([reviewed], ["UZ"], today)).toEqual([]);
  });

  it("fails without a rule, with a placeholder, or with an expired rule", () => {
    expect(launchGateProblems([], ["UZ"], today)).toEqual([
      { country: "UZ", reason: "no age rule" },
    ]);
    expect(launchGateProblems([{ ...reviewed, is_placeholder: true }], ["UZ"], today)).toEqual([
      { country: "UZ", reason: "placeholder age rule" },
    ]);
    expect(
      launchGateProblems([{ ...reviewed, next_review_due: "2026-12-14" }], ["UZ"], today),
    ).toEqual([{ country: "UZ", reason: "age rule expired on 2026-12-14" }]);
  });

  it("fails when the reviewer or source is missing or still a placeholder", () => {
    expect(
      launchGateProblems(
        [{ ...reviewed, reviewed_by: "PLACEHOLDER - not reviewed" }],
        ["UZ"],
        today,
      ),
    ).toEqual([{ country: "UZ", reason: "age rule has no reviewer" }]);
    expect(launchGateProblems([{ ...reviewed, source_ref: " " }], ["UZ"], today)).toEqual([
      { country: "UZ", reason: "age rule has no source" },
    ]);
  });

  it("checks every launch country", () => {
    expect(launchGateProblems([reviewed], ["UZ", "KZ"], today)).toEqual([
      { country: "KZ", reason: "no age rule" },
    ]);
  });

  it("defaults to Uzbekistan and refuses malformed codes", () => {
    expect(parseCountries(undefined)).toEqual(["UZ"]);
    expect(parseCountries(" uz, kz ,uz")).toEqual(["UZ", "KZ"]);
    expect(() => parseCountries("UZB")).toThrow();
  });
});
