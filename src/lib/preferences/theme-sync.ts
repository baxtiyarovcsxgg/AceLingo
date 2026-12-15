/**
 * Carries the theme stored in the user's settings to the browser once, at sign-in (ADR 0030).
 * next-themes keeps the theme in localStorage, which the server cannot write, so the server
 * sets this short-lived cookie and `ThemeSync` applies it and deletes it.
 */
export const themeSyncCookie = "acelingo-theme-sync";
export const themeSyncMaxAgeSeconds = 300;

const syncedThemes = ["system", "light", "dark"] as const;
export type SyncedTheme = (typeof syncedThemes)[number];

export function parseSyncedTheme(value: string | undefined | null): SyncedTheme | null {
  return syncedThemes.find((theme) => theme === value) ?? null;
}

/** The cookie's value in a `document.cookie` string, if it holds a known theme. */
export function readThemeSyncCookie(cookieHeader: string): SyncedTheme | null {
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === themeSyncCookie) return parseSyncedTheme(rest.join("="));
  }
  return null;
}

/** Cookie options for the server. Readable by script on purpose: it holds only a theme name. */
export function themeSyncCookieOptions(secure: boolean) {
  return {
    path: "/",
    maxAge: themeSyncMaxAgeSeconds,
    sameSite: "lax" as const,
    httpOnly: false,
    secure,
  };
}
