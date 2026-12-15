# 0026. Nonce-based CSP on every page, security headers, opt-in Sentry

- Status: Accepted
- Date: 2026-12-15

## Context

Task 1.23 requires a Content-Security-Policy without `'unsafe-inline'` for scripts, the usual
security headers, and error monitoring before beta ("a test error reaches Sentry").

Next.js streams React Server Component data in inline `<script>` tags. Hashes cannot cover
them (they differ per request), so the only strict option is a per-request nonce. A nonce
needs a request-time render: statically prerendered pages (and PPR static shells under
`cacheComponents`) would ship without it and every inline script would be blocked. The
product owner chose the strict policy over static pages (decision in the project thread,
2026-12-15).

## Decision

- **CSP with a nonce.** `src/proxy.ts` builds the policy with a fresh 128-bit nonce for every
  page request (`src/lib/security/headers.ts`), sets it on the response and forwards it as a
  request header, so Next.js adds the nonce to its own scripts. `script-src` is
  `'self' 'nonce-…' 'strict-dynamic'`; `'unsafe-eval'` only under `next dev`.
  `style-src` keeps `'unsafe-inline'`, because React, Radix and next-themes set inline styles,
  and styles cannot run code. `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`,
  `form-action 'self' <supabase>`; `connect-src` lists Supabase and, when on, Sentry.
- **Every page renders per request.** The root layout reads the nonce from `headers()` and has
  `export const instant = false`, so pages are dynamic. Cost: no static HTML for marketing
  pages; acceptable for Phase 1 traffic and revisited if marketing pages need a CDN cache.
- **Inline scripts we own get the nonce:** next-themes takes it through `ThemeProvider`.
- **Zod runs jitless** (`src/lib/security/zod-jitless.ts`), imported first by
  `instrumentation-client.ts` and by the theme provider: Zod otherwise probes `new Function`,
  which the CSP reports as a violation.
- **Static headers** for every response in `next.config.ts`: `X-Content-Type-Options`,
  `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Cross-Origin-Opener-Policy: same-origin`, a `Permissions-Policy` turning off camera,
  microphone, geolocation, payment, USB and FLoC, and HSTS (2 years, preload) only over https.
  `x-powered-by` is off.
- **Sentry is opt-in.** `@sentry/nextjs` starts only when `NEXT_PUBLIC_SENTRY_DSN` is set
  (one DSN per environment, so staging and production never mix). Errors only: no tracing,
  no session replay, `sendDefaultPii: false`, and `beforeSend` strips the user, cookies,
  request body, query string and every header except the user agent. The browser SDK is
  loaded with a dynamic import only when a DSN exists. `onRequestError` reports errors from
  rendering, route handlers and server actions.
- **Test error:** `GET /api/v1/debug/error` throws on purpose outside production (404 in
  production), to check a deployment reports to Sentry.
- **Source maps** are not uploaded yet (`withSentryConfig` is not used); that comes with a
  `SENTRY_AUTH_TOKEN` in CI. Stack traces in Sentry are minified until then.

## Consequences

- `tests/e2e/security-headers.spec.ts` checks the headers, that the nonce changes per request,
  and that public and signed-in pages raise zero CSP violations. Any new inline script or
  third-party origin must be added on purpose, with a test.
- Sentry was verified locally against a stand-in ingest server: the server test error and a
  browser error arrived, with the request scrubbed, and no CSP violation. Real delivery needs
  the owner's Sentry project and DSN in Vercel.
- The Sentry server SDK logs a warning that `@sentry/server-runtime-injection` is missing
  from the traced output. It only affects span recording, which is off.
