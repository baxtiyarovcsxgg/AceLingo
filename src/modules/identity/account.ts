import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Assurance, AssuranceLevel } from "./mfa";
import {
  isOnboardingIntent,
  isOnboardingStep,
  type OnboardingIntent,
  type OnboardingStep,
} from "./onboarding";
import { hasRecentRecovery } from "./recovery";

export type Eligibility = "pending" | "eligible" | "rejected";

export type CurrentAccount = {
  id: string;
  displayName: string;
  eligibility: Eligibility;
  onboardingStep: OnboardingStep;
  onboardingIntent: OnboardingIntent | null;
  residenceCountry: string | null;
};

/**
 * The signed-in user as RLS lets them see themselves, or null when signed out. Reads the
 * session cookie, so callers must sit inside a <Suspense> boundary.
 */
export async function getCurrentAccount(): Promise<CurrentAccount | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const id = auth?.claims.sub;
  if (!id) return null;

  const [{ data: profile }, { data: state }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", id).maybeSingle(),
    supabase
      .from("account_state")
      .select("eligibility, onboarding_step, onboarding_intent, residence_country")
      .eq("user_id", id)
      .maybeSingle(),
  ]);
  if (!profile || !state) return null;
  return {
    id,
    displayName: profile.display_name,
    eligibility: state.eligibility as Eligibility,
    onboardingStep: isOnboardingStep(state.onboarding_step) ? state.onboarding_step : "locale",
    onboardingIntent: isOnboardingIntent(state.onboarding_intent) ? state.onboarding_intent : null,
    residenceCountry: state.residence_country,
  };
}

export type ProfileDefaults = { displayName: string; dailyGoalMinutes: number };

/** The caller's name and daily goal, to prefill the profile step. */
export async function getProfileDefaults(userId: string): Promise<ProfileDefaults> {
  const supabase = await createClient();
  const [{ data: profile }, { data: settings }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle(),
    supabase.from("user_settings").select("daily_goal_minutes").eq("user_id", userId).maybeSingle(),
  ]);
  return {
    displayName: profile?.display_name ?? "",
    dailyGoalMinutes: settings?.daily_goal_minutes ?? 15,
  };
}

export type LearnableLanguage = {
  code: string;
  nativeName: string;
  framework: string;
  levels: { id: string; code: string }[];
};

/**
 * Languages a learner can add, each with its default framework and that framework's levels
 * in order (public catalog data).
 */
export async function getLearnableLanguages(): Promise<LearnableLanguage[]> {
  const supabase = await createClient();
  const [{ data: languages }, { data: frameworks }, { data: levels }] = await Promise.all([
    supabase.from("languages").select("code, name_native").eq("is_learnable", true).order("code"),
    supabase
      .from("language_frameworks")
      .select("language_code, framework_code")
      .eq("is_default", true),
    supabase.from("proficiency_levels").select("id, code, framework_code, rank").order("rank"),
  ]);
  return (languages ?? []).flatMap((language) => {
    const framework = frameworks?.find((f) => f.language_code === language.code)?.framework_code;
    if (!framework) return [];
    return [
      {
        code: language.code,
        nativeName: language.name_native,
        framework,
        levels: (levels ?? [])
          .filter((level) => level.framework_code === framework)
          .map((level) => ({ id: level.id, code: level.code })),
      },
    ];
  });
}

/** True when this request's session was opened by an email link within the recovery window. */
export async function hasRecoverySession(): Promise<boolean> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  return hasRecentRecovery(auth?.claims.amr, Math.floor(Date.now() / 1000));
}

/**
 * The session's assurance level and the user's verified authenticators. The factor list comes
 * from Supabase Auth (getUser), not from the cookie, so a factor added on another device counts.
 */
export async function getAssurance(): Promise<Assurance> {
  const supabase = await createClient();
  const [{ data: auth }, { data: user }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.auth.getUser(),
  ]);
  const level = auth?.claims.aal;
  if (!auth?.claims.sub || !user.user) return { level: null, factors: [] };
  return {
    level: level === "aal2" ? "aal2" : ("aal1" satisfies AssuranceLevel),
    factors: (user.user.factors ?? [])
      .filter((factor) => factor.factor_type === "totp" && factor.status === "verified")
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((factor) => ({ id: factor.id, name: factor.friendly_name ?? "" })),
  };
}
