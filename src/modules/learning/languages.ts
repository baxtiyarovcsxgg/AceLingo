import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isLanguageStatus, type LanguageStatus, levelLabel, sortLanguages } from "./levels";

/** A proficiency level; `label` is the code as shown, the same in every interface language. */
export type Level = { id: string; code: string; label: string };

export type LearnableLanguage = {
  code: string;
  nativeName: string;
  framework: string;
  levels: Level[];
};

/**
 * Languages a learner can add, each with its default framework and that framework's levels
 * in order (public catalog data).
 */
export async function getLearnableLanguages(): Promise<LearnableLanguage[]> {
  const supabase = await createClient();
  const [{ data: languages }, { data: frameworks }, { data: levels }] = await Promise.all([
    supabase.from("languages").select("code, name_native").eq("is_learnable", true).order("code"),
    supabase
      .from("language_frameworks")
      .select("language_code, framework_code")
      .eq("is_default", true),
    supabase.from("proficiency_levels").select("id, code, framework_code, rank").order("rank"),
  ]);
  return (languages ?? []).flatMap((language) => {
    const framework = frameworks?.find((f) => f.language_code === language.code)?.framework_code;
    if (!framework) return [];
    return [
      {
        code: language.code,
        nativeName: language.name_native,
        framework,
        levels: (levels ?? [])
          .filter((level) => level.framework_code === framework)
          .map((level) => ({ id: level.id, code: level.code, label: levelLabel(level.code) })),
      },
    ];
  });
}

export type MyLanguage = {
  id: string;
  code: string;
  name: string;
  framework: string;
  isPrimary: boolean;
  status: LanguageStatus;
  /** The learner's own estimate; a placement result, when there is one, is shown beside it. */
  selfLevel: Level | null;
  placementLevel: Level | null;
  levels: Level[];
};

/**
 * The caller's languages, primary first, with the levels of each language's framework. RLS
 * returns only the caller's own rows here, because the query filters on their id.
 */
export async function getMyLanguages(): Promise<MyLanguage[]> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) return [];
  const [{ data: rows }, { data: languages }, { data: levels }] = await Promise.all([
    supabase
      .from("learner_languages")
      .select(
        "id, language_code, framework_code, is_primary, status, self_level_id, placement_level_id",
      )
      .eq("user_id", userId),
    supabase.from("languages").select("code, name_native"),
    supabase.from("proficiency_levels").select("id, code, framework_code, rank").order("rank"),
  ]);
  const level = (id: string | null) => {
    const found = id ? levels?.find((item) => item.id === id) : undefined;
    return found ? { id: found.id, code: found.code, label: levelLabel(found.code) } : null;
  };
  return sortLanguages(
    (rows ?? []).map((row) => ({
      id: row.id,
      code: row.language_code,
      name:
        languages?.find((item) => item.code === row.language_code)?.name_native ??
        row.language_code,
      framework: row.framework_code,
      isPrimary: row.is_primary,
      status: isLanguageStatus(row.status) ? row.status : "active",
      selfLevel: level(row.self_level_id),
      placementLevel: level(row.placement_level_id),
      levels: (levels ?? [])
        .filter((item) => item.framework_code === row.framework_code)
        .map((item) => ({ id: item.id, code: item.code, label: levelLabel(item.code) })),
    })),
  );
}
