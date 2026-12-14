import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { fontVariables } from "./fonts";
import "./globals.css";

// Locale-aware `lang`/`dir` (tasks 1.6-1.7) replace these placeholders.
export const metadata: Metadata = {
  title: "AceLingo",
};

// Explicit props instead of the generated `LayoutProps` global, so `tsc` works on a clean
// checkout without running `next typegen` (which needs the full environment).
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    // next-themes sets the theme class on <html> before hydration.
    <html lang="en" className={`${fontVariables} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
