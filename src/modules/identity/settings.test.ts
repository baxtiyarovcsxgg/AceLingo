import { describe, expect, it } from "vitest";
import { goalChoices, isTheme, settingsSchema, timezoneChoices, timezoneLabel } from "./settings";

const valid = {
  displayName: "  Ann  ",
  uiLocale: "ru",
  theme: "dark",
  timezone: "Asia/Tashkent",
  dailyGoalMinutes: "20",
};

describe("settingsSchema", () => {
  it("accepts and normalises a valid form", () => {
    expect(settingsSchema.parse(valid)).toEqual({
      ...valid,
      displayName: "Ann",
      dailyGoalMinutes: 20,
    });
  });

  it("rejects values the database would refuse, with message keys", () => {
    const issues = (input: Partial<typeof valid>) =>
      settingsSchema.safeParse({ ...valid, ...input }).error?.issues.map((i) => i.message);
    expect(issues({ displayName: " " })).toEqual(["displayNameRequired"]);
    expect(issues({ displayName: "x".repeat(81) })).toEqual(["displayNameTooLong"]);
    expect(issues({ uiLocale: "xx" })).toEqual(["localeInvalid"]);
    expect(issues({ theme: "sepia" })).toEqual(["themeInvalid"]);
    expect(issues({ timezone: "" })).toEqual(["timezoneInvalid"]);
    expect(issues({ dailyGoalMinutes: "4" })).toEqual(["goalRequired"]);
    expect(issues({ dailyGoalMinutes: "241" })).toEqual(["goalRequired"]);
  });
});

describe("settings choices", () => {
  it("knows the themes", () => {
    expect(isTheme("system")).toBe(true);
    expect(isTheme("sepia")).toBe(false);
  });

  it("keeps a stored goal that is not one of the standard options", () => {
    expect(goalChoices(15)).toEqual([5, 10, 15, 20, 30, 45, 60]);
    expect(goalChoices(90)).toEqual([5, 10, 15, 20, 30, 45, 60, 90]);
  });

  it("always offers UTC and the stored zone", () => {
    expect(timezoneChoices(["Europe/Berlin", "Asia/Tashkent"], "Etc/GMT+5")).toEqual([
      "Asia/Tashkent",
      "Etc/GMT+5",
      "Europe/Berlin",
      "UTC",
    ]);
    expect(timezoneLabel("America/Argentina/Buenos_Aires")).toBe("America/Argentina/Buenos Aires");
  });
});
