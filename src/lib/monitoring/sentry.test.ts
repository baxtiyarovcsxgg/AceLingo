import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { scrubEvent, sentryOptions, sentryOrigin } from "./sentry";

describe("sentry", () => {
  it("never sends personal data or traces", () => {
    const options = sentryOptions({
      dsn: "https://k@o1.ingest.sentry.io/2",
      environment: "staging",
    });
    expect(options.sendDefaultPii).toBe(false);
    expect(options.tracesSampleRate).toBe(0);
    expect(options.environment).toBe("staging");
  });

  it("strips the user, cookies, body, query and headers from events", () => {
    const event = scrubEvent({
      type: undefined,
      user: { id: "u1", email: "a@b.c" },
      request: {
        url: "https://app.example/en/settings?token=secret",
        query_string: "token=secret",
        cookies: { sb: "session" },
        data: { password: "x" },
        headers: { cookie: "sb=session", authorization: "Bearer t", "user-agent": "UA" },
      },
    } as ErrorEvent);
    expect(event.user).toBeUndefined();
    expect(event.request).toEqual({
      url: "https://app.example/en/settings",
      headers: { "user-agent": "UA" },
    });
  });

  it("reads the ingest origin from a DSN", () => {
    expect(sentryOrigin("https://key@o123.ingest.de.sentry.io/456")).toBe(
      "https://o123.ingest.de.sentry.io",
    );
    expect(sentryOrigin(undefined)).toBeUndefined();
  });
});
