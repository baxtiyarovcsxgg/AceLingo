import { z } from "zod";
import { isCountryCode } from "./countries";

/**
 * Form contracts shared by the browser (instant feedback) and Server Actions (the check that
 * counts). Messages are keys under `Auth.errors` in the message catalogs.
 */
export const minPasswordLength = 10;
export const maxPasswordLength = 72; // bcrypt limit used by Supabase Auth

const email = z.string().trim().toLowerCase().email("emailInvalid").max(254, "emailInvalid");

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "passwordRequired").max(maxPasswordLength, "passwordTooLong"),
});
export type SignInInput = z.infer<typeof signInSchema>;

/** Earliest and latest accepted birth years, given the current year. */
export function birthYearRange(currentYear: number) {
  return { earliest: currentYear - 100, latest: currentYear };
}

/**
 * The age-gate declaration: country of residence, month and year of birth, and the terms.
 * Asked at email sign-up, and on the eligibility step after Google sign-in.
 */
const declarationShape = {
  residenceCountry: z.string().refine(isCountryCode, "countryRequired"),
  birthYear: z.coerce.number<string>().int("birthMonthRequired"),
  birthMonth: z.coerce
    .number<string>()
    .int()
    .min(1, "birthMonthRequired")
    .max(12, "birthMonthRequired"),
  termsAccepted: z.literal(true, "termsRequired"),
};

function refineBirthMonth(
  value: { birthYear: number; birthMonth: number },
  ctx: z.core.$RefinementCtx,
) {
  const now = new Date();
  const { earliest, latest } = birthYearRange(now.getUTCFullYear());
  const inFuture =
    value.birthYear > latest ||
    (value.birthYear === latest && value.birthMonth > now.getUTCMonth() + 1);
  if (value.birthYear < earliest || inFuture) {
    ctx.addIssue({ code: "custom", path: ["birthYear"], message: "birthMonthRequired" });
  }
}

export const declarationSchema = z.object(declarationShape).superRefine(refineBirthMonth);
export type DeclarationInput = z.input<typeof declarationSchema>;
export type DeclarationData = z.output<typeof declarationSchema>;

export const signUpSchema = z
  .object({
    displayName: z.string().trim().min(1, "displayNameRequired").max(80, "displayNameTooLong"),
    email,
    password: z
      .string()
      .min(minPasswordLength, "passwordTooShort")
      .max(maxPasswordLength, "passwordTooLong"),
    ...declarationShape,
  })
  .superRefine(refineBirthMonth);
export type SignUpInput = z.input<typeof signUpSchema>;
export type SignUpData = z.output<typeof signUpSchema>;

/** `YYYY-MM`, the only form in which a birth date is ever sent or stored. */
export function birthMonthValue(data: Pick<DeclarationData, "birthYear" | "birthMonth">) {
  return `${data.birthYear}-${String(data.birthMonth).padStart(2, "0")}`;
}

export const resendSchema = z.object({ email });

/** A six-digit code from an authenticator app. Spaces are allowed, as apps often show them. */
export const totpCodeSchema = z.object({
  code: z
    .string()
    .transform((value) => value.replace(/\s+/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, "mfaCodeFormat")),
});
export type TotpCodeInput = z.input<typeof totpCodeSchema>;

/** Asks for a password reset link. Same shape as the resend form: just the address. */
export const forgotPasswordSchema = z.object({ email });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

const newPassword = z
  .string()
  .min(minPasswordLength, "passwordTooShort")
  .max(maxPasswordLength, "passwordTooLong");

/** The new password, typed twice so a typo can't lock the user out again. */
export const newPasswordSchema = z
  .object({ password: newPassword, confirm: z.string() })
  .refine((value) => value.password === value.confirm, {
    path: ["confirm"],
    message: "passwordsDiffer",
  });
export type NewPasswordInput = z.infer<typeof newPasswordSchema>;

/**
 * Error codes a form can show. Database refusals arrive from Supabase Auth as
 * `registration_refused:<reason>` (private.before_user_created).
 */
export const formErrorCodes = [
  "invalidCredentials",
  "emailNotConfirmed",
  "notEligible",
  "countryNotAvailable",
  "belowConsentAge",
  "invalidDeclaration",
  "termsRequired",
  "weakPassword",
  "samePassword",
  "recoveryExpired",
  "mfaCodeInvalid",
  "mfaRequired",
  "rateLimited",
  "unexpected",
] as const;
export type FormErrorCode = (typeof formErrorCodes)[number];

export function signUpErrorCode(message: string | undefined, code?: string): FormErrorCode {
  switch (message) {
    case "registration_refused:country_not_reviewed":
      return "countryNotAvailable";
    case "registration_refused:below_consent_age":
      return "belowConsentAge";
    case "registration_refused:invalid_declaration":
      return "invalidDeclaration";
    case "registration_refused:terms_not_accepted":
      return "termsRequired";
  }
  if (code === "weak_password") return "weakPassword";
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit") {
    return "rateLimited";
  }
  return "unexpected";
}

export function signInErrorCode(code: string | undefined): FormErrorCode {
  if (code === "invalid_credentials") return "invalidCredentials";
  if (code === "email_not_confirmed") return "emailNotConfirmed";
  if (code === "over_request_rate_limit") return "rateLimited";
  return "unexpected";
}

export function updatePasswordErrorCode(code: string | undefined): FormErrorCode {
  if (code === "same_password") return "samePassword";
  if (code === "weak_password") return "weakPassword";
  if (code === "over_request_rate_limit") return "rateLimited";
  if (code === "session_not_found" || code === "reauthentication_needed") {
    return "recoveryExpired";
  }
  return "unexpected";
}

/** Maps a `complete_eligibility` result that kept the account pending to a form error. */
export function eligibilityErrorCode(result: string): FormErrorCode {
  if (result === "terms_not_accepted") return "termsRequired";
  if (result === "invalid_declaration") return "invalidDeclaration";
  return "unexpected";
}

/** Maps Supabase MFA errors (verify, enroll, unenroll) to form errors. */
export function mfaErrorCode(code: string | undefined): FormErrorCode {
  if (code === "mfa_verification_failed" || code === "mfa_challenge_expired") {
    return "mfaCodeInvalid";
  }
  if (code === "insufficient_aal") return "mfaRequired";
  if (code === "over_request_rate_limit" || code === "mfa_verification_rejected") {
    return "rateLimited";
  }
  return "unexpected";
}
