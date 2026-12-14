import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { defaultLocale, isEnabledLocale } from "@/modules/i18n";
import { resetLinkInvalidPath, resetPasswordPath } from "@/modules/identity";

/**
 * Target of the password reset email: verifies the one-time token hash, which opens a recovery
 * session on this device, then shows the new-password form. A token hash works once, so an
 * expired, reused or tampered link goes to a page that sends a new one.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[locale]/auth/recovery">,
) {
  const { locale: raw } = await params;
  const locale = isEnabledLocale(raw) ? raw : defaultLocale;
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");

  const target = request.nextUrl.clone();
  target.search = "";
  target.pathname = `/${locale}${resetLinkInvalidPath}`;

  if (tokenHash && type === "recovery") {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
    if (!error) target.pathname = `/${locale}${resetPasswordPath}`;
  }
  return NextResponse.redirect(target);
}
