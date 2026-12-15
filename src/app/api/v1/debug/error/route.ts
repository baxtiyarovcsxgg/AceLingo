import { connection } from "next/server";
import { serverEnv } from "@/lib/env/server";

/**
 * Throws on purpose, so a deployment can check that server errors reach Sentry (task 1.23).
 * Never available in production.
 */
export async function GET() {
  await connection();
  if (serverEnv.APP_ENV === "production") return new Response(null, { status: 404 });
  throw new Error("AceLingo Sentry test error");
}
