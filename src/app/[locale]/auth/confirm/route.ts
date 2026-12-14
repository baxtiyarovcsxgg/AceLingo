import type { EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { defaultLocale, isEnabledLocale } from "@/modules/i18n";
import { afterSignInPath } from "@/modules/identity";

const allowedTypes = new Set<EmailOtpType>(["email", "signup"]);

/**
 * Target of the confirmation email: verifies the one-time token hash, which signs the user in
 * on this device, then opens the dashboard. Any failure (expired, reused or tampered link)
 * goes to a page that can send a new link.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[locale]/auth/confirm">,
) {
  const { locale: raw } = await params;
  const locale = isEnabledLocale(raw) ? raw : defaultLocale;
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailOtpType | null;

  const target = request.nextUrl.clone();
  target.search = "";
  target.pathname = `/${locale}/link-expired`;

  if (tokenHash && type && allowedTypes.has(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) target.pathname = `/${locale}${afterSignInPath}`;
  }
  return NextResponse.redirect(target);
}
