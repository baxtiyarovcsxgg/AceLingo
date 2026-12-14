import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { enabledLocales, interfaceLocales } from "../../src/modules/i18n/locales";

/**
 * The database's ui_locales rows (seeded by migration) and the app's interface locales must
 * describe the same locales, or a user could save a locale the app cannot route to.
 */
const migration = readFileSync(
  path.join(process.cwd(), "supabase/migrations/20261214160000_catalogs.sql"),
  "utf8",
);

function seededUiLocales() {
  const block = /insert into public\.ui_locales[^;]*;/.exec(migration)?.[0];
  if (!block) throw new Error("ui_locales seed not found");
  return [...block.matchAll(/\('([^']+)',\s*'([^']+)',\s*'(ltr|rtl)',\s*(true|false)\)/g)].map(
    ([, code, nameNative, direction, enabled]) => ({
      code,
      nameNative,
      direction,
      enabled: enabled === "true",
    }),
  );
}

describe("ui_locales seed", () => {
  const rows = seededUiLocales();

  it("lists exactly the app's interface locales", () => {
    expect(rows.map((row) => row.code).sort()).toEqual(Object.keys(interfaceLocales).sort());
  });

  it("enables exactly the routable locales", () => {
    expect(
      rows
        .filter((row) => row.enabled)
        .map((row) => row.code)
        .sort(),
    ).toEqual([...enabledLocales].sort());
  });

  it("matches each locale's direction and native name", () => {
    for (const row of rows) {
      const app = interfaceLocales[row.code as keyof typeof interfaceLocales];
      expect(row, row.code).toMatchObject({ direction: app.dir, nameNative: app.nativeName });
    }
  });
});
