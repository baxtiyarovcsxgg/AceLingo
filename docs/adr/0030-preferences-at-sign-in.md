# 0030. Stored interface language and theme apply at sign-in

- Status: Accepted
- Date: 2026-12-15
- Amends: [0023](0023-dashboard-and-settings.md)

## Context

ADR 0023 left two things for later: opening the app in the stored interface language after
sign-in, and applying the stored theme at sign-in on another device. The locale lives in the
URL (ADR 0003), and the header switcher lets anyone change it per page. The theme lives in
`localStorage` (next-themes), which the server cannot write.

## Decision

- **Only at the moment of sign-in.** The stored values apply when a sign-in completes, and
  not on every request. Afterwards the URL decides the language and the header switcher
  decides the theme on this device, as before. Sign-in completes in three places:
  - a password sign-in without an authenticator;
  - a correct authenticator code;
  - the Google callback.

  A session that still owes an authenticator code cannot read its settings (RLS, ADR
  0018). The values therefore apply after the code, not before it.

- **Language.** `getSignInPreferences` reads `user_settings` with the client that just
  signed in. The redirect goes to the stored locale when it is enabled. Otherwise it goes to
  the locale of the page the user signed in on.
- **Theme.** The server sets `acelingo-theme-sync`, a cookie that lasts 5 minutes, is
  `SameSite=Lax`, is readable by script, and holds only `system`, `light` or `dark`.
  `ThemeSync` sits inside the theme provider. It applies the theme with `setTheme` and
  deletes the cookie. No inline script is added, so the nonce CSP of ADR 0026 is unchanged.
  The page can paint once in the device's previous theme before the switch, which is
  acceptable once per sign-in.

## Consequences

- Playwright signs in on a fresh device. It checks that the page opens in the stored
  language and dark theme, that the cookie is gone, and that the URL decides the language
  again afterwards. A unit test covers the cookie parser and its options.
- Email confirmation (a new account) keeps the sign-up page's locale, which is also the
  stored one.
