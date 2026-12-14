import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { refreshSession } from "@/lib/supabase/proxy";
import { redirectForUnknownLocale, routing } from "@/modules/i18n";
import {
  afterSignInPath,
  isGuestOnlyPath,
  isProtectedPath,
  signInPath,
  splitLocale,
} from "@/modules/identity";

const intl = createMiddleware(routing);

/**
 * Runs before every page request:
 * 1. sends unsupported locale prefixes to the default locale;
 * 2. lets next-intl add or validate the locale prefix;
 * 3. refreshes the Supabase session cookie, so Server Components see a current session;
 * 4. sends signed-out visitors away from app pages, and signed-in users away from sign-in.
 * This is a convenience, not the security boundary: layouts check again and RLS decides.
 */
export default async function proxy(request: NextRequest) {
  const target = redirectForUnknownLocale(request.nextUrl.pathname);
  if (target) {
    const url = request.nextUrl.clone();
    url.pathname = target;
    return NextResponse.redirect(url);
  }

  const response = intl(request);
  if (response.headers.has("location")) return response;

  const { signedIn } = await refreshSession(request, response);
  const { locale, rest } = splitLocale(request.nextUrl.pathname);

  const redirectTo =
    !signedIn && isProtectedPath(rest)
      ? signInPath
      : signedIn && isGuestOnlyPath(rest)
        ? afterSignInPath
        : null;
  if (!redirectTo) return response;

  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${redirectTo}`;
  url.search = "";
  const redirect = NextResponse.redirect(url);
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

export const config = {
  // Everything except API routes, Next.js internals, Vercel internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
