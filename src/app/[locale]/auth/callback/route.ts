import { type NextRequest, NextResponse } from "next/server";
import { publicEnv } from "@/lib/env/public";
import { themeSyncCookie, themeSyncCookieOptions } from "@/lib/preferences/theme-sync";
import { createClient } from "@/lib/supabase/server";
import { defaultLocale, isEnabledLocale } from "@/modules/i18n";
import { afterSignInPath, getSignInPreferences, oauthFailedPath } from "@/modules/identity";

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

  let theme: string | null = null;
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // The stored interface language and theme apply at sign-in (ADR 0030). A new account
      // has no settings yet beyond the defaults, and one with an authenticator reads them
      // only after its code.
      const preferences = await getSignInPreferences(supabase);
      target.pathname = `/${preferences.locale ?? locale}${afterSignInPath}`;
      theme = preferences.theme;
    }
  }
  const response = NextResponse.redirect(target);
  if (theme) {
    const secure = publicEnv.NEXT_PUBLIC_APP_URL.startsWith("https://");
    response.cookies.set(themeSyncCookie, theme, themeSyncCookieOptions(secure));
  }
  return response;
}
