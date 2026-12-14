import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Assurance, AssuranceLevel } from "./mfa";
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

/**
 * The session's assurance level and the user's verified authenticators. The factor list comes
 * from Supabase Auth (getUser), not from the cookie, so a factor added on another device counts.
 */
export async function getAssurance(): Promise<Assurance> {
  const supabase = await createClient();
  const [{ data: auth }, { data: user }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.auth.getUser(),
  ]);
  const level = auth?.claims.aal;
  if (!auth?.claims.sub || !user.user) return { level: null, factors: [] };
  return {
    level: level === "aal2" ? "aal2" : ("aal1" satisfies AssuranceLevel),
    factors: (user.user.factors ?? [])
      .filter((factor) => factor.factor_type === "totp" && factor.status === "verified")
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((factor) => ({ id: factor.id, name: factor.friendly_name ?? "" })),
  };
}
