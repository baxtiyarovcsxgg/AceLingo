"use server";

import { createClient } from "@/lib/supabase/server";
import {
  createOrganizationErrorCode,
  type CreateOrganizationInput,
  createOrganizationSchema,
} from "./schemas";

/** What an organization form reports back. Errors are keys under `Organizations.errors`. */
export type OrgResult =
  { ok: true } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

/** Creates a school, language school or company with the caller as its first admin. */
export async function createOrganization(input: CreateOrganizationInput): Promise<OrgResult> {
  const parsed = createOrganizationSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      fieldErrors[key] ??= issue.message;
    }
    return { ok: false, fieldErrors };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_organization", {
    p_name: parsed.data.name,
    p_slug: parsed.data.slug,
    p_type: parsed.data.type,
    p_country: parsed.data.country,
  });
  if (error) {
    const code = createOrganizationErrorCode(error.message, error.code);
    return code === "slugTaken" || code === "slugInvalid"
      ? { ok: false, fieldErrors: { slug: code } }
      : { ok: false, error: code };
  }
  return { ok: true };
}

/** Opens the caller's personal space for teaching on their own (idempotent). */
export async function startTeachingOnMyOwn(): Promise<OrgResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ensure_personal_organization");
  if (error) return { ok: false, error: createOrganizationErrorCode(error.message, error.code) };
  return { ok: true };
}
