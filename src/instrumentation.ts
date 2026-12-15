import * as Sentry from "@sentry/nextjs";
import { serverEnv } from "@/lib/env/server";
import { sentryOptions } from "@/lib/monitoring/sentry";

/** Starts error monitoring on the server and edge runtimes when a DSN is configured. */
export function register() {
  const dsn = serverEnv.NEXT_PUBLIC_SENTRY_DSN;
  if (dsn) Sentry.init(sentryOptions({ dsn, environment: serverEnv.APP_ENV }));
}

/** Reports errors thrown while rendering, in route handlers and in server actions. */
export const onRequestError = Sentry.captureRequestError;
