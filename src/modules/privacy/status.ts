import "server-only";
import { createClient } from "@/lib/supabase/server";
import { exportDownloadName } from "./tables";

export type ExportStatus = {
  /** A signed download link for the latest export while its file is kept (7 days). */
  download: { url: string; completedAt: string; expiresAt: string } | null;
  /** When the next export can be requested; null when it can be requested now. */
  nextAllowedAt: string | null;
};

const linkSeconds = 24 * 60 * 60;

/** The caller's latest export and whether a new one can be requested. */
export async function getExportStatus(): Promise<ExportStatus> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) return { download: null, nextAllowedAt: null };
  const { data: latest } = await supabase
    .from("data_requests")
    .select("file_path, completed_at, file_expires_at")
    .eq("user_id", userId)
    .eq("kind", "export")
    .eq("status", "completed")
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!latest?.completed_at) return { download: null, nextAllowedAt: null };

  const now = Date.now();
  const completed = new Date(latest.completed_at);
  const next = completed.getTime() + linkSeconds * 1000;
  const nextAllowedAt = next > now ? new Date(next).toISOString() : null;
  if (
    !latest.file_path ||
    !latest.file_expires_at ||
    new Date(latest.file_expires_at).getTime() <= now
  ) {
    return { download: null, nextAllowedAt };
  }
  const { data: signed } = await supabase.storage
    .from("exports")
    .createSignedUrl(latest.file_path, linkSeconds, { download: exportDownloadName(completed) });
  return {
    download: signed
      ? {
          url: signed.signedUrl,
          completedAt: latest.completed_at,
          expiresAt: latest.file_expires_at,
        }
      : null,
    nextAllowedAt,
  };
}

/** True when the account signs in with a password, so deletion asks for it. */
export async function hasPasswordSignIn(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return (data.user?.identities ?? []).some((identity) => identity.provider === "email");
}
