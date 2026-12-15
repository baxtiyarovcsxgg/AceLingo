"use server";

import { refresh } from "next/cache";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { verifyPassword } from "@/lib/supabase/verify-password";
import { redirect } from "@/modules/i18n/navigation";
import { defaultLocale, isEnabledLocale } from "@/modules/i18n";
import {
  type DeletionInput,
  deletionErrorCode,
  deletionSchema,
  signedInRecently,
} from "./deletion";
import { buildExportZip } from "./export";
import { exportedTables, exportErrorCode, exportFileName } from "./tables";

/** Errors are keys under `Privacy.errors`. */
export type ExportResult = { ok: true } | { ok: false; error: string };

/**
 * Builds the caller's export under their own session: the database opens the request (one at
 * a time, one per 24 hours), the ZIP is stored at exports/{user_id}/{request_id}.zip, and the
 * database marks it done. Older export files are removed, so at most one is kept.
 */
export async function exportMyData(locale: string): Promise<ExportResult> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) return { ok: false, error: "unexpected" };

  const { data: requestId, error: requestError } = await supabase.rpc("request_data_export");
  if (requestError || !requestId) {
    return { ok: false, error: exportErrorCode(requestError?.message) };
  }
  try {
    const t = await getTranslations({
      locale: isEnabledLocale(locale) ? locale : defaultLocale,
      namespace: "Privacy.readme",
    });
    const readme = [
      t("title"),
      "",
      t("generated", { date: new Date().toISOString() }),
      t("format"),
      "",
      ...exportedTables.map((table) => `- ${exportFileName(table)}`),
      "",
    ].join("\n");
    const zip = await buildExportZip(supabase, userId, readme);

    const folder = userId;
    const { data: old } = await supabase.storage.from("exports").list(folder);
    const path = `${folder}/${requestId}.zip`;
    const { error: uploadError } = await supabase.storage
      .from("exports")
      .upload(path, zip, { contentType: "application/zip", upsert: false });
    if (uploadError) throw new Error(uploadError.message);
    const { error: completeError } = await supabase.rpc("complete_data_export", {
      p_request: requestId,
    });
    if (completeError) throw new Error(completeError.message);
    const stale = (old ?? []).map((file) => `${folder}/${file.name}`).filter((p) => p !== path);
    if (stale.length > 0) await supabase.storage.from("exports").remove(stale);
  } catch {
    await supabase.rpc("fail_data_export", { p_request: requestId });
    return { ok: false, error: "unexpected" };
  }
  refresh();
  return { ok: true };
}

/** Errors are keys under `Privacy.deletion.errors`. */
export type DeletionResult = { ok: true } | { ok: false; error: string };

/**
 * Requests deletion after re-authentication: the password for accounts that have one, a
 * sign-in within the last 10 minutes for accounts that use Google only. Authenticator users
 * are already at aal2 here (the app gate and the database both require it). Afterwards every
 * session of the account is signed out.
 */
export async function requestAccountDeletion(
  input: DeletionInput,
  locale: string,
): Promise<DeletionResult> {
  const parsed = deletionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "confirmRequired" };
  const supabase = await createClient();
  const [{ data: auth }, { data: user }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.auth.getUser(),
  ]);
  if (!auth?.claims.sub || !user.user) return { ok: false, error: "unexpected" };

  const hasPassword = (user.user.identities ?? []).some(
    (identity) => identity.provider === "email",
  );
  if (hasPassword) {
    if (!parsed.data.password || !user.user.email) return { ok: false, error: "passwordRequired" };
    if (!(await verifyPassword(user.user.email, parsed.data.password))) {
      return { ok: false, error: "passwordWrong" };
    }
  } else if (!signedInRecently(auth.claims.amr, Math.floor(Date.now() / 1000))) {
    return { ok: false, error: "signInAgain" };
  }

  const { error } = await supabase.rpc("request_account_deletion");
  if (error) return { ok: false, error: deletionErrorCode(error.message) };
  await supabase.auth.signOut({ scope: "global" });
  redirect({ href: "/sign-in", locale: isEnabledLocale(locale) ? locale : defaultLocale });
  return { ok: true };
}

/** Keeps the account: the lock ends and the request is marked cancelled. */
export async function cancelAccountDeletion(): Promise<DeletionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_account_deletion");
  if (error) return { ok: false, error: deletionErrorCode(error.message) };
  refresh();
  return { ok: true };
}
