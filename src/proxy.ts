import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { publicEnv } from "@/lib/env/public";
import { serverEnv } from "@/lib/env/server";
import { sentryOrigin } from "@/lib/monitoring/sentry";
import { contentSecurityPolicy, createNonce } from "@/lib/security/headers";
import { refreshSession } from "@/lib/supabase/proxy";
import { redirectForUnknownLocale, routing } from "@/modules/i18n";
import {
  afterSignInPath,
  isGuestOnlyPath,
  isProtectedPath,
  maintenancePath,
  signInPath,
  splitLocale,
} from "@/modules/identity";

const intl = createMiddleware(routing);

/**
 * Runs before every page request:
 * 1. sends unsupported locale prefixes to the default locale;
 * 2. lets next-intl add or validate the locale prefix;
 * 3. refreshes the Supabase session cookie, so Server Components see a current session;
 * 4. sends signed-out visitors away from app pages, and signed-in users away from sign-in;
 * 5. shows the maintenance page instead of anything else while MAINTENANCE_MODE is on;
 * 6. sets a Content-Security-Policy with a fresh nonce, which Next.js adds to its scripts.
 * This is a convenience, not the security boundary: layouts check again and RLS decides.
 */
export default async function proxy(request: NextRequest) {
  const csp = contentSecurityPolicy({
    nonce: createNonce(),
    supabaseUrl: publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    development: process.env.NODE_ENV === "development",
    https: publicEnv.NEXT_PUBLIC_APP_URL.startsWith("https:"),
    sentryOrigin: sentryOrigin(publicEnv.NEXT_PUBLIC_SENTRY_DSN),
  });
  return withCsp(await route(request, csp), csp);
}

async function route(request: NextRequest, csp: string) {
  const target = redirectForUnknownLocale(request.nextUrl.pathname);
  if (target) {
    const url = request.nextUrl.clone();
    url.pathname = target;
    return NextResponse.redirect(url);
  }

  const response = intl(request);
  if (response.headers.has("location")) return response;

  const { locale, rest } = splitLocale(request.nextUrl.pathname);
  if (serverEnv.MAINTENANCE_MODE === "on") {
    // Every page, form post and server action shows the maintenance page; sessions are not
    // refreshed. API routes are outside this proxy and check the flag themselves.
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${maintenancePath}`;
    const headers = new Headers(request.headers);
    headers.set("content-security-policy", csp);
    return NextResponse.rewrite(url, { request: { headers } });
  }
  forwardRequestHeader(response, request, "content-security-policy", csp);

  const { signedIn } = await refreshSession(request, response);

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

/**
 * Passes a header to the page render, the way NextResponse.next({ request: { headers } })
 * does, on a response that next-intl already created (it may be a rewrite).
 */
function forwardRequestHeader(
  response: NextResponse,
  request: NextRequest,
  name: string,
  value: string,
) {
  const headers = new Headers(request.headers);
  headers.set(name, value);
  const forwarded = NextResponse.next({ request: { headers } });
  for (const [key, header] of forwarded.headers) {
    if (key === "x-middleware-override-headers" || key.startsWith("x-middleware-request-")) {
      response.headers.set(key, header);
    }
  }
}

function withCsp(response: NextResponse, csp: string) {
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // Everything except API routes, Next.js internals, Vercel internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
