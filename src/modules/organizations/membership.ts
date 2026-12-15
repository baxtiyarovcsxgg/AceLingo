import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * True when the caller is an active admin of a school, language school or company (not of
 * their personal space). RLS shows only the caller's own memberships and live organizations.
 */
export async function administersOrganization(): Promise<boolean> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) return false;
  const { data } = await supabase
    .from("organization_members")
    .select("id, organizations!inner(type)")
    .eq("user_id", userId)
    .eq("role", "institution_admin")
    .eq("status", "active")
    .neq("organizations.type", "personal")
    .limit(1);
  return (data ?? []).length > 0;
}
