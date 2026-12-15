import { describe, expect, it } from "vitest";
import { isLanguageStatus, learningErrorCode, levelLabel, sortLanguages } from "./levels";

describe("learner languages", () => {
  it("formats level codes the same in every language", () => {
    expect(levelLabel("TOPIK_1")).toBe("TOPIK 1");
    expect(levelLabel("B2")).toBe("B2");
  });

  it("knows the statuses the database accepts", () => {
    expect(isLanguageStatus("paused")).toBe(true);
    expect(isLanguageStatus("deleted")).toBe(false);
    expect(isLanguageStatus(undefined)).toBe(false);
  });

  it("lists the primary language first, then active, paused and archived by name", () => {
    const item = (name: string, status: "active" | "paused" | "archived", isPrimary = false) => ({
      name,
      status,
      isPrimary,
    });
    const sorted = sortLanguages([
      item("Español", "archived"),
      item("Deutsch", "paused"),
      item("日本語", "active"),
      item("한국어", "paused", true),
      item("Français", "active"),
    ]);
    expect(sorted.map((language) => language.name)).toEqual([
      "한국어",
      "Français",
      "日本語",
      "Deutsch",
      "Español",
    ]);
  });

  it("maps database refusals to message keys", () => {
    expect(learningErrorCode("primary_language_archived")).toBe("primaryArchived");
    expect(learningErrorCode("too_many_languages")).toBe("tooManyLanguages");
    expect(learningErrorCode("framework_not_available")).toBe("languageUnavailable");
    expect(learningErrorCode("not_found")).toBe("notFound");
    expect(learningErrorCode("anything else")).toBe("unexpected");
  });
});
