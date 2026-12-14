import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { redirectForUnknownLocale, routing } from "@/modules/i18n";

const intl = createMiddleware(routing);

/**
 * Runs before every page request: sends unsupported locale prefixes to the default locale,
 * then lets next-intl add or validate the locale prefix. Session refresh and route guards
 * join here in task 1.12.
 */
export default function proxy(request: NextRequest) {
  const target = redirectForUnknownLocale(request.nextUrl.pathname);
  if (target) {
    const url = request.nextUrl.clone();
    url.pathname = target;
    return NextResponse.redirect(url);
  }
  return intl(request);
}

export const config = {
  // Everything except API routes, Next.js internals, Vercel internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
