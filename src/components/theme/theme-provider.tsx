"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ReactNode } from "react";
import "@/lib/security/zod-jitless";
import { ThemeSync } from "./theme-sync";

/**
 * Applies `.light` or `.dark` to <html> before paint, following the system by default. Its
 * inline script carries the request's CSP nonce. At sign-in, `ThemeSync` applies the theme
 * stored in the user's settings.
 */
export function ThemeProvider({
  children,
  nonce,
}: Readonly<{ children: ReactNode; nonce?: string }>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      nonce={nonce}
    >
      <ThemeSync />
      {children}
    </NextThemesProvider>
  );
}
