"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isLanguageStatus, learningErrorCode } from "./levels";

/** What a language action reports back. Errors are keys under `Languages.errors`. */
export type LanguageResult = { ok: true } | { ok: false; error: string };

const id = z.uuid();
const addSchema = z.object({
  language: z.string().min(1).max(16),
  level: z.union([z.literal(""), z.uuid()]),
});

async function run(
  call: (supabase: Awaited<ReturnType<typeof createClient>>) => PromiseLike<{
    error: { message: string } | null;
  }>,
): Promise<LanguageResult> {
  const supabase = await createClient();
  const { error } = await call(supabase);
  if (error) return { ok: false, error: learningErrorCode(error.message) };
  refresh();
  return { ok: true };
}

/** Adds a language, or brings back an archived one with its history. */
export async function addLanguage(input: { language: string; level: string }) {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "languageRequired" } satisfies LanguageResult;
  return run((supabase) =>
    supabase.rpc("add_learner_language", {
      p_language: parsed.data.language,
      ...(parsed.data.level ? { p_self_level: parsed.data.level } : {}),
    }),
  );
}

/** Records the learner's own estimate of their level; every change stays in the history. */
export async function changeLevel(learnerLanguage: string, level: string) {
  if (!id.safeParse(learnerLanguage).success || !id.safeParse(level).success) {
    return { ok: false, error: "levelInvalid" } satisfies LanguageResult;
  }
  return run((supabase) =>
    supabase.rpc("set_self_level", { p_learner_language: learnerLanguage, p_level: level }),
  );
}

export async function makePrimary(learnerLanguage: string) {
  if (!id.safeParse(learnerLanguage).success) {
    return { ok: false, error: "notFound" } satisfies LanguageResult;
  }
  return run((supabase) =>
    supabase.rpc("set_primary_language", { p_learner_language: learnerLanguage }),
  );
}

/** Pause, resume, archive or restore. */
export async function changeStatus(learnerLanguage: string, status: string) {
  if (!id.safeParse(learnerLanguage).success || !isLanguageStatus(status)) {
    return { ok: false, error: "unexpected" } satisfies LanguageResult;
  }
  return run((supabase) =>
    supabase.rpc("set_learner_language_status", {
      p_learner_language: learnerLanguage,
      p_status: status,
    }),
  );
}
