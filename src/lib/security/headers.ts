/**
 * Security headers (task 1.23). The Content-Security-Policy carries a fresh nonce per request,
 * set by the proxy; Next.js reads it from the request header and adds it to every script it
 * renders. No script runs without that nonce, so there is no 'unsafe-inline' for scripts.
 */

export type CspOptions = {
  nonce: string;
  /** Supabase API origin: the browser talks to it for Auth and Storage. */
  supabaseUrl: string;
  /** `next dev` needs eval for React's error overlay; production never does. */
  development: boolean;
  /** Upgrade http subresources only when the app itself is served over https. */
  https: boolean;
  /** Sentry ingest origin, when error monitoring is on. */
  sentryOrigin?: string;
};

export function contentSecurityPolicy({
  nonce,
  supabaseUrl,
  development,
  https,
  sentryOrigin,
}: CspOptions) {
  const supabase = new URL(supabaseUrl).origin;
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(development ? ["'unsafe-eval'"] : []),
    ],
    // React, Radix and next-themes set inline styles; styles cannot run code.
    "style-src": ["'self'", "'unsafe-inline'"],
    // data: for the authenticator QR code, blob: for local previews.
    "img-src": ["'self'", "data:", "blob:", supabase],
    "font-src": ["'self'"],
    "connect-src": ["'self'", supabase, ...(sentryOrigin ? [sentryOrigin] : [])],
    "frame-src": ["'none'"],
    "frame-ancestors": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    // OAuth sign-in posts a form whose answer redirects to Supabase Auth.
    "form-action": ["'self'", supabase],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
  };
  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`);
  if (https) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

/** Headers for every response, set in next.config.ts. */
export function staticSecurityHeaders({ https }: { https: boolean }) {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    },
    ...(https
      ? [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ]
      : []),
  ];
}

/** A random, base64 nonce: 128 bits from the Web Crypto API (available in the proxy). */
export function createNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/** The nonce inside a policy built by `contentSecurityPolicy`, for scripts we render ourselves. */
export function nonceFromCsp(policy: string | null | undefined) {
  return /'nonce-([A-Za-z0-9+/=]+)'/.exec(policy ?? "")?.[1];
}
