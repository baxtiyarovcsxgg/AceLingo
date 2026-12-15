import { describe, expect, it } from "vitest";
import { parseSyncedTheme, readThemeSyncCookie, themeSyncCookieOptions } from "./theme-sync";

describe("theme hand-over at sign-in", () => {
  it("reads only known themes from the cookie", () => {
    expect(readThemeSyncCookie("a=1; acelingo-theme-sync=dark; b=2")).toBe("dark");
    expect(readThemeSyncCookie("acelingo-theme-sync=system")).toBe("system");
    expect(readThemeSyncCookie("acelingo-theme-sync=<script>")).toBeNull();
    expect(readThemeSyncCookie("other=dark")).toBeNull();
    expect(readThemeSyncCookie("")).toBeNull();
    expect(parseSyncedTheme(undefined)).toBeNull();
  });

  it("is short-lived, site-wide and secure on HTTPS", () => {
    expect(themeSyncCookieOptions(true)).toMatchObject({
      path: "/",
      maxAge: 300,
      sameSite: "lax",
      secure: true,
    });
    expect(themeSyncCookieOptions(false).secure).toBe(false);
  });
});
