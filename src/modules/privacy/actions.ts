"use server";

import { refresh } from "next/cache";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { defaultLocale, isEnabledLocale } from "@/modules/i18n";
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
