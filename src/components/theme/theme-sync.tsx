"use client";

import { useTheme } from "next-themes";
import { useEffect } from "react";
import { readThemeSyncCookie, themeSyncCookie } from "@/lib/preferences/theme-sync";

/** Applies the theme the server handed over at sign-in, once, then deletes the cookie. */
export function ThemeSync() {
  const { setTheme } = useTheme();
  useEffect(() => {
    const theme = readThemeSyncCookie(document.cookie);
    if (!theme) return;
    setTheme(theme);
    document.cookie = `${themeSyncCookie}=; path=/; max-age=0; samesite=lax`;
  }, [setTheme]);
  return null;
}
