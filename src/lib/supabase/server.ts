import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env/public";
import type { Database } from "./database.types";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers. It acts as the
 * signed-in user (publishable key plus the session cookie), so Postgres RLS decides access.
 * Server Components cannot write cookies; the proxy refreshes the session before they run.
 */
export async function createClient() {
  const cookieStore = await cookies();
  // The client compares token expiry with the clock; that read belongs to the request, never
  // to a prerendered shell. io() suspends during prerendering and resolves at request time.
  await io();
  return createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component: the proxy has already refreshed the session.
          }
        },
      },
    },
  );
}

export type ServerClient = Awaited<ReturnType<typeof createClient>>;
