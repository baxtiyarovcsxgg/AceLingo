import type { ErrorEvent } from "@sentry/nextjs";

/**
 * Error monitoring (task 1.23, ADR 0026). Errors only: no tracing, no session replay, no
 * personal data. Sentry is off until NEXT_PUBLIC_SENTRY_DSN is set; each environment uses
 * its own DSN, so staging errors never mix with production.
 */
export function sentryOptions({ dsn, environment }: { dsn: string; environment?: string }) {
  return {
    dsn,
    environment,
    // No IP addresses, cookies or request bodies.
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
  };
}

/** Drops what could identify a person even when sendDefaultPii is off. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    delete event.request.query_string;
    if (event.request.headers) {
      const { "user-agent": userAgent } = event.request.headers;
      event.request.headers = userAgent ? { "user-agent": userAgent } : {};
    }
    if (event.request.url) event.request.url = event.request.url.split("?")[0];
  }
  return event;
}

/** The ingest origin of a DSN (https://key@o1.ingest.sentry.io/2 → https://o1.ingest.sentry.io). */
export function sentryOrigin(dsn: string | undefined) {
  return dsn ? new URL(dsn).origin : undefined;
}
