import "server-only";
import { createClient } from "@/lib/supabase/server";
import { hasRecentRecovery } from "./recovery";

export type Eligibility = "pending" | "eligible" | "rejected";

export type CurrentAccount = {
  id: string;
  displayName: string;
  eligibility: Eligibility;
};

/**
 * The signed-in user as RLS lets them see themselves, or null when signed out. Reads the
 * session cookie, so callers must sit inside a <Suspense> boundary.
 */
export async function getCurrentAccount(): Promise<CurrentAccount | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const id = auth?.claims.sub;
  if (!id) return null;

  const [{ data: profile }, { data: state }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", id).maybeSingle(),
    supabase.from("account_state").select("eligibility").eq("user_id", id).maybeSingle(),
  ]);
  if (!profile || !state) return null;
  return {
    id,
    displayName: profile.display_name,
    eligibility: state.eligibility as Eligibility,
  };
}

/** True when this request's session was opened by an email link within the recovery window. */
export async function hasRecoverySession(): Promise<boolean> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  return hasRecentRecovery(auth?.claims.amr, Math.floor(Date.now() / 1000));
}
