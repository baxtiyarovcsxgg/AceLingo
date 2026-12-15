/**
 * Public API of the `identity` module: sign-up, sign-in, sessions and the eligibility gate.
 * Safe to import from the proxy; UI lives in `components/` and is imported by routes directly.
 */
export {
  afterSignInPath,
  isGuestOnlyPath,
  isProtectedPath,
  maintenancePath,
  oauthFailedPath,
  passwordUpdatedPath,
  resetLinkInvalidPath,
  resetPasswordPath,
  signInPath,
  splitLocale,
} from "./routes";
export { countryOptions, isCountryCode } from "./countries";
export { getSignInPreferences, type SignInPreferences } from "./preferences";
