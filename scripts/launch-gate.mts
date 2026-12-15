/**
 * Production launch gate (architecture T5, task 1.24). Fails unless every launch country has a
 * reviewed age rule: not a placeholder, not expired, with a reviewer and a source filled in.
 *
 * It reads public.age_rules through the Data API with the publishable key. That table is
 * public on purpose (the sign-up page explains the rules), so the gate needs no database
 * credentials and cannot change anything.
 *
 *   SUPABASE_URL=… SUPABASE_PUBLISHABLE_KEY=… LAUNCH_COUNTRIES=UZ node scripts/launch-gate.mts
 *
 * At runtime the database applies the same rule (private.valid_age_rule), so even a bypassed
 * gate cannot register anyone in a country without a reviewed row.
 */
import { fileURLToPath } from "node:url";

export type AgeRuleRow = {
  country_code: string;
  reviewed_by: string;
  source_ref: string;
  next_review_due: string;
  is_placeholder: boolean;
};

export type GateProblem = { country: string; reason: string };

export function parseCountries(value: string | undefined): string[] {
  const list = (value ?? "UZ")
    .split(",")
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
  for (const code of list) {
    if (!/^[A-Z]{2}$/.test(code)) throw new Error(`invalid country code "${code}"`);
  }
  if (list.length === 0) throw new Error("LAUNCH_COUNTRIES is empty");
  return [...new Set(list)];
}

/** Problems that block a launch; an empty list means the gate passes. `today` is YYYY-MM-DD. */
export function launchGateProblems(
  rows: AgeRuleRow[],
  countries: string[],
  today: string,
): GateProblem[] {
  const problems: GateProblem[] = [];
  for (const country of countries) {
    const row = rows.find((r) => r.country_code === country);
    if (!row) problems.push({ country, reason: "no age rule" });
    else if (row.is_placeholder) problems.push({ country, reason: "placeholder age rule" });
    else if (row.next_review_due < today)
      problems.push({ country, reason: `age rule expired on ${row.next_review_due}` });
    else if (!row.reviewed_by.trim() || /placeholder/i.test(row.reviewed_by))
      problems.push({ country, reason: "age rule has no reviewer" });
    else if (!row.source_ref.trim() || /placeholder/i.test(row.source_ref))
      problems.push({ country, reason: "age rule has no source" });
  }
  return problems;
}

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required");
  const countries = parseCountries(process.env.LAUNCH_COUNTRIES);

  const query = new URL("/rest/v1/age_rules", url);
  query.searchParams.set(
    "select",
    "country_code,reviewed_by,source_ref,next_review_due,is_placeholder",
  );
  query.searchParams.set("country_code", `in.(${countries.join(",")})`);
  const response = await fetch(query, { headers: { apikey: key } });
  if (!response.ok) throw new Error(`age_rules request failed with HTTP ${response.status}`);
  const rows = (await response.json()) as AgeRuleRow[];

  const problems = launchGateProblems(rows, countries, new Date().toISOString().slice(0, 10));
  if (problems.length > 0) {
    for (const p of problems) console.error(`Launch gate: ${p.country}: ${p.reason}`);
    process.exit(1);
  }
  console.log(`Launch gate passed for ${countries.join(", ")}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(`Launch gate: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
