import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

// Fonts (task 1.4), themes (task 1.3) and locale-aware `lang`/`dir` (tasks 1.6-1.7)
// replace these placeholders.
export const metadata: Metadata = {
  title: "AceLingo",
};

// Explicit props instead of the generated `LayoutProps` global, so `tsc` works on a clean
// checkout without running `next typegen` (which needs the full environment).
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
