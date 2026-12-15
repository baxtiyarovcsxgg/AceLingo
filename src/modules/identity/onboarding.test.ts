import { describe, expect, it } from "vitest";
import {
  firstLanguageSchema,
  isOnboardingIntent,
  isOnboardingStep,
  levelLabel,
  onboardingErrorCode,
  previousStep,
  profileSchema,
  stepNumber,
  visibleStepCount,
} from "./onboarding";

describe("onboarding steps", () => {
  it("numbers the four visible steps", () => {
    expect(visibleStepCount).toBe(4);
    expect(stepNumber("locale")).toBe(1);
    expect(stepNumber("role_setup")).toBe(4);
    expect(stepNumber("completed")).toBeNull();
  });

  it("goes back one step, never from the first or after finishing", () => {
    expect(previousStep("intent")).toBe("locale");
    expect(previousStep("role_setup")).toBe("profile");
    expect(previousStep("locale")).toBeNull();
    expect(previousStep("completed")).toBeNull();
  });

  it("recognises steps and intents the database uses", () => {
    expect(isOnboardingStep("role_setup")).toBe(true);
    expect(isOnboardingStep("dashboard")).toBe(false);
    expect(isOnboardingIntent("school")).toBe(true);
    expect(isOnboardingIntent("admin")).toBe(false);
  });
});

describe("profile step", () => {
  it("accepts a trimmed name and a listed daily goal", () => {
    const parsed = profileSchema.parse({ displayName: "  Aziza K. ", dailyGoalMinutes: "20" });
    expect(parsed).toEqual({ displayName: "Aziza K.", dailyGoalMinutes: 20 });
  });

  it("refuses an empty name and a goal outside the list", () => {
    const result = profileSchema.safeParse({ displayName: " ", dailyGoalMinutes: "7" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message).sort()).toEqual([
      "displayNameRequired",
      "goalRequired",
    ]);
  });
});

describe("first language step", () => {
  it("allows no level ('not sure yet') or a level id", () => {
    expect(firstLanguageSchema.safeParse({ language: "ja", level: "" }).success).toBe(true);
    expect(
      firstLanguageSchema.safeParse({
        language: "ja",
        level: "3f6c1a3e-6a0b-4b8e-9c55-1c1b2a3d4e5f",
      }).success,
    ).toBe(true);
    expect(firstLanguageSchema.safeParse({ language: "ja", level: "N4" }).success).toBe(false);
    expect(
      firstLanguageSchema.safeParse({ language: "", level: "" }).error?.issues[0]?.message,
    ).toBe("languageRequired");
  });
});

describe("onboarding errors and labels", () => {
  it("maps database refusals to message keys", () => {
    expect(onboardingErrorCode("framework_not_available")).toBe("languageUnavailable");
    expect(onboardingErrorCode("step_not_ready")).toBe("stepNotReady");
    expect(onboardingErrorCode("something else")).toBe("unexpected");
  });

  it("formats level codes the same in every language", () => {
    expect(levelLabel("TOPIK_1")).toBe("TOPIK 1");
    expect(levelLabel("B2")).toBe("B2");
  });
});
