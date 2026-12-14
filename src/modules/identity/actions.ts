"use server";

import { refresh } from "next/cache";
import { redirect as redirectExternal } from "next/navigation";
import { publicEnv } from "@/lib/env/public";
import type { OAuthProvider } from "@/lib/env/schema";
import { createClient } from "@/lib/supabase/server";
import { defaultLocale, type EnabledLocale, isEnabledLocale } from "@/modules/i18n";
import { redirect } from "@/modules/i18n/navigation";
import { hasRecentRecovery } from "./recovery";
import { afterSignInPath, oauthFailedPath, passwordUpdatedPath, signInPath } from "./routes";
import {
  birthMonthValue,
  type DeclarationInput,
  declarationSchema,
  eligibilityErrorCode,
  type ForgotPasswordInput,
  type FormErrorCode,
  forgotPasswordSchema,
  type NewPasswordInput,
  newPasswordSchema,
  resendSchema,
  signInErrorCode,
  type SignInInput,
  signInSchema,
  signUpErrorCode,
  type SignUpInput,
  signUpSchema,
  updatePasswordErrorCode,
} from "./schemas";

/** What a form action reports back. Field errors are message keys under `Auth.errors`. */
export type FormResult =
  { ok: true } | { ok: false; error?: FormErrorCode; fieldErrors?: Record<string, string> };

function localeOrDefault(locale: unknown): EnabledLocale {
  return isEnabledLocale(locale) ? locale : defaultLocale;
}

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] ??= issue.message;
  }
  return errors;
}

/** Where confirmation links send the browser: our token-hash handler, in the user's locale. */
function confirmUrl(locale: EnabledLocale) {
  return new URL(`/${locale}/auth/confirm`, publicEnv.NEXT_PUBLIC_APP_URL).toString();
}

/** Where an OAuth provider returns the browser after consent, through Supabase Auth. */
function callbackUrl(locale: EnabledLocale) {
  return new URL(`/${locale}/auth/callback`, publicEnv.NEXT_PUBLIC_APP_URL).toString();
}

/** Where reset links send the browser: our recovery token handler, in the user's locale. */
function recoveryUrl(locale: EnabledLocale) {
  return new URL(`/${locale}/auth/recovery`, publicEnv.NEXT_PUBLIC_APP_URL).toString();
}

/**
 * Email sign-up. The declaration (country, birth month, terms) goes to Supabase Auth as
 * metadata; the database hook and the new-user trigger decide eligibility. Signing up with an
 * address that already has an account looks the same as a new sign-up, so the form never
 * reveals which emails are registered.
 */
export async function signUp(input: SignUpInput, locale: string): Promise<FormResult> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  const data = parsed.data;
  const ui = localeOrDefault(locale);

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: data.email,
    password: data.password,
    options: {
      emailRedirectTo: confirmUrl(ui),
      data: {
        display_name: data.displayName,
        ui_locale: ui,
        residence_country: data.residenceCountry,
        birth_month: birthMonthValue(data),
        terms_accepted: data.termsAccepted,
      },
    },
  });
  if (error) return { ok: false, error: signUpErrorCode(error.message, error.code) };
  return { ok: true };
}

/** Email and password sign-in. A rejected account is signed straight out again. */
export async function signIn(input: SignInInput, locale: string): Promise<FormResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  const ui = localeOrDefault(locale);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { ok: false, error: signInErrorCode(error?.code) };

  const { data: state } = await supabase
    .from("account_state")
    .select("eligibility")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (state?.eligibility === "rejected") {
    await supabase.auth.signOut();
    return { ok: false, error: "notEligible" };
  }

  redirect({ href: afterSignInPath, locale: ui });
  return { ok: true };
}

/** Sends a new confirmation link. Always reports success, so it reveals nothing. */
export async function resendConfirmation(
  input: { email: string },
  locale: string,
): Promise<FormResult> {
  const parsed = resendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: confirmUrl(localeOrDefault(locale)) },
  });
  if (error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit") {
    return { ok: false, error: "rateLimited" };
  }
  return { ok: true };
}

/**
 * Emails a one-time reset link. Always reports success unless rate limited, so the form never
 * reveals which emails have accounts.
 */
export async function requestPasswordReset(
  input: ForgotPasswordInput,
  locale: string,
): Promise<FormResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: recoveryUrl(localeOrDefault(locale)),
  });
  if (error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit") {
    return { ok: false, error: "rateLimited" };
  }
  return { ok: true };
}

/**
 * Sets a new password in a session opened by a reset link, then signs the account out on every
 * device, which also ends this recovery session: the link and the session work once. A normal
 * session can't use this action; changing a known password belongs to settings (task 1.21).
 */
export async function updatePassword(input: NewPasswordInput, locale: string): Promise<FormResult> {
  const parsed = newPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  const ui = localeOrDefault(locale);

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!hasRecentRecovery(auth?.claims.amr, Math.floor(Date.now() / 1000))) {
    return { ok: false, error: "recoveryExpired" };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, error: updatePasswordErrorCode(error.code) };

  await supabase.auth.signOut({ scope: "global" });
  redirect({ href: passwordUpdatedPath, locale: ui });
  return { ok: true };
}

/**
 * Starts OAuth sign-in or sign-up with a provider enabled for this deployment. Supabase Auth
 * returns the provider's consent URL; the PKCE verifier stays in a cookie on this device.
 * New accounts pass the database gate on the eligibility step (task 1.14).
 */
export async function signInWithProvider(provider: OAuthProvider, locale: string) {
  const ui = localeOrDefault(locale);
  if (!publicEnv.NEXT_PUBLIC_AUTH_PROVIDERS.includes(provider)) {
    redirect({ href: signInPath, locale: ui });
    return;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: callbackUrl(ui) },
  });
  if (error || !data.url) {
    redirect({ href: oauthFailedPath, locale: ui });
    return;
  }
  redirectExternal(data.url);
}

/**
 * The eligibility step: declares country and birth month once and accepts the terms, in one
 * database call that also records consent. The page then re-renders: an adult in a reviewed
 * country sees the app, and a refused declaration rejects the account, and the gate shows why.
 */
export async function completeEligibility(
  input: DeclarationInput,
  locale: string,
): Promise<FormResult> {
  const parsed = declarationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  const ui = localeOrDefault(locale);

  const supabase = await createClient();
  const { data: result, error } = await supabase.rpc("complete_eligibility", {
    p_country: parsed.data.residenceCountry,
    p_birth_month: `${birthMonthValue(parsed.data)}-01`,
    p_terms_accepted: parsed.data.termsAccepted,
  });
  // 42501: signed out, or the declaration was already made elsewhere. The gate shows which.
  if (error && error.code !== "42501") return { ok: false, error: "unexpected" };
  if (result === "ok") {
    // Google does not carry the interface language; keep the one the step was shown in.
    const { data: auth } = await supabase.auth.getClaims();
    if (auth?.claims.sub) {
      await supabase.from("user_settings").update({ ui_locale: ui }).eq("user_id", auth.claims.sub);
    }
  } else if (result === "terms_not_accepted" || result === "invalid_declaration") {
    return { ok: false, error: eligibilityErrorCode(result) };
  }
  // The gate sits in the app layout, which a redirect to the same page would not re-render.
  refresh();
  return { ok: true };
}

/** Ends the session on this device and returns to the home page. */
export async function signOut(formData: FormData) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect({ href: "/", locale: localeOrDefault(formData.get("locale")) });
}
