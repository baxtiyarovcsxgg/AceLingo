/**
 * Paths (after the locale prefix) that need a signed-in user. The proxy redirects signed-out
 * visitors before rendering; the app layout checks again, and RLS is the final authority.
 */
export const protectedPrefixes = [
  "/dashboard",
  "/languages",
  "/settings",
  "/security",
  "/onboarding",
] as const;

/** Paths only for signed-out visitors; signed-in users are sent to the dashboard. */
export const guestOnlyPaths = ["/sign-in", "/sign-up", "/forgot-password"] as const;

export const signInPath = "/sign-in";
export const afterSignInPath = "/dashboard";

/**
 * Set at sign-in, read once by the account gate: the stored interface language and theme
 * are applied on the first signed-in page, then the cookie is cleared. Holds no data.
 */
export const applyPreferencesCookie = "acelingo-apply-prefs";

/** Where an eligible account finishes setting itself up before the app opens. */
export const onboardingPath = "/onboarding";

/** Password reset: the form behind a reset link, its failure page and its success page. */
export const resetPasswordPath = "/reset-password";
export const resetLinkInvalidPath = "/reset-link-expired";
export const passwordUpdatedPath = "/password-updated";

/** The code challenge for accounts with an authenticator, and where they manage it. */
export const mfaChallengePath = "/mfa";
export const securityPath = "/security";

/** Name, interface language, theme, time zone and daily goal. */
export const settingsPath = "/settings";

/** Where a failed or cancelled OAuth sign-in lands. */
export const oauthFailedPath = "/sign-in-failed";

function matches(path: string, prefix: string) {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** Splits `/en/dashboard` into `{ locale: "en", rest: "/dashboard" }`. */
/** Shown for every page while MAINTENANCE_MODE is on (the proxy rewrites to it). */
export const maintenancePath = "/maintenance";

export function splitLocale(pathname: string) {
  const [, locale = "", ...rest] = pathname.split("/");
  return { locale, rest: `/${rest.join("/")}`.replace(/\/$/, "") || "/" };
}

export function isProtectedPath(rest: string) {
  return protectedPrefixes.some((prefix) => matches(rest, prefix));
}

export function isGuestOnlyPath(rest: string) {
  return guestOnlyPaths.some((path) => rest === path);
}
