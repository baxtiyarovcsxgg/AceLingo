import { z } from "zod";

/**
 * Environment contract. Every variable the code reads is declared here and nowhere else.
 * A new variable is added in the same task that introduces its service, together with
 * `.env.example`.
 *
 * This file must stay free of `server-only` and path aliases: `next.config.ts` imports it to
 * validate the environment at build and dev-server start.
 */

const nonEmpty = z.string().trim().min(1, "is required");

/** OAuth providers the app knows how to offer. */
export const oauthProviders = ["google"] as const;
export type OAuthProvider = (typeof oauthProviders)[number];

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url({ protocol: /^https?$/ }),
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: nonEmpty.refine(
    (v) => v.startsWith("sb_publishable_"),
    "must be a Supabase publishable key (sb_publishable_...), not a legacy anon or secret key",
  ),
  // Comma-separated OAuth providers configured in this Supabase project, e.g. "google".
  // A sign-in button appears only for a provider listed here (no dead buttons).
  NEXT_PUBLIC_AUTH_PROVIDERS: z
    .string()
    .optional()
    .transform((value, ctx) => {
      const list = (value ?? "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      for (const item of list) {
        if (!(oauthProviders as readonly string[]).includes(item)) {
          ctx.addIssue({ code: "custom", message: `unknown provider "${item}"` });
        }
      }
      return [...new Set(list)] as OAuthProvider[];
    }),
  // Error monitoring (ADR 0026). Optional: without it Sentry stays off. One DSN per environment.
  NEXT_PUBLIC_SENTRY_DSN: z.url({ protocol: /^https$/ }).optional(),
});

export const serverEnvSchema = publicEnvSchema
  .extend({
    APP_ENV: z.enum(["development", "staging", "production"]),
    // Bypasses RLS. Set only for local CLI work and admin scripts, never in Vercel
    // (architecture revision 6, U2). Read only through src/lib/supabase/admin.ts.
    SUPABASE_SECRET_KEY: nonEmpty
      .refine((v) => v.startsWith("sb_secret_"), "must be a Supabase secret key (sb_secret_...)")
      .optional(),
    // "on" shows every page as down for maintenance, e.g. during a restore from backup
    // (docs/runbooks/backup-restore.md). Changing it needs a redeploy.
    MAINTENANCE_MODE: z.enum(["on", "off"]).default("off"),
  })
  .superRefine((env, ctx) => {
    if (env.APP_ENV === "development") return;
    for (const key of ["NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_SUPABASE_URL"] as const) {
      if (!env[key].startsWith("https://")) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `must use https outside development (APP_ENV=${env.APP_ENV})`,
        });
      }
    }
    if (env.SUPABASE_SECRET_KEY !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["SUPABASE_SECRET_KEY"],
        message: "must not be set in staging or production deployments",
      });
    }
  });

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class EnvValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid environment variables:\n${issues.map((i) => `  - ${i}`).join("\n")}`);
    this.name = "EnvValidationError";
  }
}

type Source = Record<string, string | undefined>;

function parse<T extends z.ZodType>(schema: T, source: Source): z.infer<T> {
  // Treat empty strings as missing, so an unfilled line copied from .env.example fails.
  const cleaned = Object.fromEntries(
    Object.entries(source).map(([k, v]) => [k, v === "" ? undefined : v]),
  );
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    // Report names and reasons only, never values: they may be secrets.
    throw new EnvValidationError(
      result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    );
  }
  return result.data;
}

export const parsePublicEnv = (source: Source): PublicEnv => parse(publicEnvSchema, source);
export const parseServerEnv = (source: Source): ServerEnv => parse(serverEnvSchema, source);
