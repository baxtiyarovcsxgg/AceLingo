"use client";

import { useTheme } from "next-themes";
import { useEffect } from "react";
import { applyPreferencesCookie } from "../routes";

/**
 * Applies the theme saved in settings once after sign-in, then clears the request for it, so
 * a theme picked later in the header stays until the next sign-in.
 */
export function ApplyStoredPreferences({ theme }: { theme?: string }) {
  const { setTheme } = useTheme();
  useEffect(() => {
    if (theme) setTheme(theme);
    document.cookie = `${applyPreferencesCookie}=; path=/; max-age=0; samesite=lax`;
  }, [theme, setTheme]);
  return null;
}
