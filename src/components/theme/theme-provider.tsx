"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ReactNode } from "react";
import "@/lib/security/zod-jitless";

/**
 * Applies `.light` or `.dark` to <html> before paint, following the system by default. Its
 * inline script carries the request's CSP nonce.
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
      {children}
    </NextThemesProvider>
  );
}
