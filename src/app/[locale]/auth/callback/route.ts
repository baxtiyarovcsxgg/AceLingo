import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { defaultLocale, isEnabledLocale } from "@/modules/i18n";
import { afterSignInPath, applyPreferencesCookie, oauthFailedPath } from "@/modules/identity";

/**
 * Where Supabase Auth returns the browser after Google consent: exchanges the one-time code
 * for a session, using the PKCE verifier cookie set on this device when sign-in started. A
 * cancelled consent, a reused code or a code from another browser lands on the failure page.
 * The dashboard's gate then shows the eligibility step to a new account.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[locale]/auth/callback">,
) {
  const { locale: raw } = await params;
  const locale = isEnabledLocale(raw) ? raw : defaultLocale;
  const code = request.nextUrl.searchParams.get("code");

  const target = request.nextUrl.clone();
  target.search = "";
  target.pathname = `/${locale}${oauthFailedPath}`;

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) target.pathname = `/${locale}${afterSignInPath}`;
  }
  const response = NextResponse.redirect(target);
  if (target.pathname.endsWith(afterSignInPath)) {
    // The account gate applies the stored language and theme once (see applyPreferencesCookie).
    response.cookies.set(applyPreferencesCookie, "1", {
      path: "/",
      maxAge: 600,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    });
  }
  return response;
}
