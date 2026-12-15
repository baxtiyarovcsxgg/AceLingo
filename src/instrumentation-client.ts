// Must come first: it switches Zod to jitless mode before anything validates (CSP, no eval).
import "@/lib/security/zod-jitless";
import { publicEnv } from "@/lib/env/public";
import { sentryOptions } from "@/lib/monitoring/sentry";

/**
 * Browser error monitoring. The SDK is loaded only when a DSN is configured, so builds without
 * Sentry ship none of it.
 */
const dsn = publicEnv.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  void import("@sentry/nextjs").then((Sentry) => Sentry.init(sentryOptions({ dsn })));
}
