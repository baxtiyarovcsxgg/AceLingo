import type { Metadata } from "next";
import { locale as rootLocale } from "next/root-params";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { nonceFromCsp } from "@/lib/security/headers";
import { isEnabledLocale, localeDirection, routing } from "@/modules/i18n";
import { fontVariables } from "../fonts";
import "../globals.css";

// Pages render per request (see below), so navigations into them may wait for the server.
export const instant = false;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  return { title: t("title"), description: t("description") };
}

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  // Reading the request makes every page render per request, so the proxy's CSP nonce
  // reaches every script (ADR 0026).
  const nonce = nonceFromCsp((await headers()).get("content-security-policy"));
  const locale = await rootLocale();
  if (!isEnabledLocale(locale)) notFound();

  return (
    // next-themes sets the theme class on <html> before hydration.
    <html
      lang={locale}
      dir={localeDirection(locale)}
      className={`${fontVariables} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <NextIntlClientProvider>
          <ThemeProvider nonce={nonce}>{children}</ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
