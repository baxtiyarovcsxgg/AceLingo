import { z } from "zod";

/**
 * The onboarding flow (task 1.19). The current step lives in `account_state` and moves only
 * through database functions that check each step's prerequisites, so a closed browser
 * resumes where the user left off. These definitions mirror the database's.
 */
export const onboardingSteps = ["locale", "intent", "profile", "role_setup", "completed"] as const;
export type OnboardingStep = (typeof onboardingSteps)[number];

export const onboardingIntents = ["learn", "teach", "school"] as const;
export type OnboardingIntent = (typeof onboardingIntents)[number];

export function isOnboardingStep(value: unknown): value is OnboardingStep {
  return typeof value === "string" && (onboardingSteps as readonly string[]).includes(value);
}

export function isOnboardingIntent(value: unknown): value is OnboardingIntent {
  return typeof value === "string" && (onboardingIntents as readonly string[]).includes(value);
}

/** 1-based position among the four visible steps; `completed` has none. */
export function stepNumber(step: OnboardingStep) {
  return step === "completed" ? null : onboardingSteps.indexOf(step) + 1;
}
export const visibleStepCount = onboardingSteps.length - 1;

/** The step before this one, for the Back button. */
export function previousStep(step: OnboardingStep): OnboardingStep | null {
  const index = onboardingSteps.indexOf(step);
  return index > 0 && step !== "completed" ? onboardingSteps[index - 1]! : null;
}

export const dailyGoalOptions = [5, 10, 15, 20, 30, 45, 60] as const;

/** Messages are keys under `Onboarding.errors`. */
export const profileSchema = z.object({
  displayName: z.string().trim().min(1, "displayNameRequired").max(80, "displayNameTooLong"),
  dailyGoalMinutes: z.coerce
    .number<string>()
    .refine((value) => (dailyGoalOptions as readonly number[]).includes(value), "goalRequired"),
  timezone: z.string().max(64).optional(),
});
export type ProfileInput = z.input<typeof profileSchema>;
export type ProfileData = z.output<typeof profileSchema>;

export const firstLanguageSchema = z.object({
  language: z.string().min(1, "languageRequired").max(16),
  level: z.union([z.literal(""), z.uuid()]),
});
export type FirstLanguageInput = z.input<typeof firstLanguageSchema>;

/** Error codes the onboarding functions raise, mapped to `Onboarding.errors` keys. */
export function onboardingErrorCode(message: string | undefined) {
  switch (message) {
    case "language_not_available":
    case "framework_not_available":
      return "languageUnavailable";
    case "invalid_level":
      return "levelInvalid";
    case "step_not_ready":
      return "stepNotReady";
    case "too_many_languages":
      return "tooManyLanguages";
    default:
      return "unexpected";
  }
}

/** "TOPIK_1" -> "TOPIK 1"; level codes are the same in every interface language. */
export function levelLabel(code: string) {
  return code.replaceAll("_", " ");
}
