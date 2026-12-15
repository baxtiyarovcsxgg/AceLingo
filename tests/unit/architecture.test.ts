import { createRequire } from "node:module";
import path from "node:path";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
const fixture = path.join(root, "tests/fixtures/architecture");

// eslint-config-next registers its resolvers under their absolute paths; reuse the same key
// so the fixture's tsconfig replaces the repository's when resolving "@/...".
const nextConfigRequire = createRequire(require.resolve("eslint-config-next"));
const tsResolver = nextConfigRequire.resolve("eslint-import-resolver-typescript");

const eslint = new ESLint({
  cwd: fixture,
  overrideConfigFile: path.join(root, "eslint.config.mjs"),
  // The repo config ignores the fixtures folder; inside the fixture cwd nothing is ignored.
  ignore: false,
  // Resolve "@/..." against the fixture's tsconfig instead of the repository's.
  overrideConfig: {
    settings: {
      "boundaries/root-path": fixture,
      "import/resolver": {
        [tsResolver]: { alwaysTryTypes: true, project: path.join(fixture, "tsconfig.json") },
      },
    },
  },
});

const ARCH_RULES = new Set(["boundaries/dependencies", "no-restricted-imports"]);

async function violations(file: string, source: string): Promise<string[]> {
  const [result] = await eslint.lintText(
    `import { value } from "${source}";\nexport const x = value;\n`,
    {
      filePath: path.join(fixture, file),
    },
  );
  return (result?.messages ?? [])
    .filter((m) => m.fatal || (m.ruleId !== null && ARCH_RULES.has(m.ruleId)))
    .map((m) => m.message);
}

// [importing file, import source, allowed?]
const cases: Array<[string, string, boolean]> = [
  // Presentation reaches modules only through their public API, actions or UI.
  ["src/app/page.tsx", "@/modules/identity", true],
  ["src/app/page.tsx", "@/modules/identity/actions", true],
  ["src/app/page.tsx", "@/modules/identity/components/form", true],
  ["src/app/page.tsx", "@/modules/identity/service", false],
  ["src/app/page.tsx", "@/modules/identity/repo", false],
  ["src/app/page.tsx", "@/lib/env", true],
  ["src/app/page.tsx", "@/components/button", true],
  ["src/components/card.tsx", "@/components/button", true],
  ["src/components/card.tsx", "@/modules/identity", false],
  ["src/modules/identity/components/form.tsx", "@/modules/identity/actions", true],
  ["src/modules/identity/components/form.tsx", "@/modules/identity/repo", false],

  // The secret-key Supabase client is reachable only from repositories and adapters.
  ["src/app/page.tsx", "@/lib/supabase/admin", false],
  ["src/modules/identity/service.ts", "@/lib/supabase/admin", false],
  ["src/modules/identity/actions.ts", "@/lib/supabase/admin", false],
  ["src/modules/identity/repo.ts", "@/lib/supabase/admin", true],
  ["src/adapters/email.ts", "@/lib/supabase/admin", true],

  // Layering inside a module.
  ["src/modules/identity/actions.ts", "@/modules/identity/service", true],
  ["src/modules/identity/actions.ts", "@/modules/identity/repo", false],
  ["src/modules/identity/service.ts", "@/modules/identity/repo", true],
  ["src/modules/identity/service.ts", "./repo", true],
  ["src/modules/identity/repo.ts", "@/modules/identity/service", true],
  ["src/modules/identity/service.ts", "@/modules/identity", false],

  // Modules talk to each other only through index.ts (or a navigation.ts entry point).
  ["src/app/page.tsx", "@/modules/identity/navigation", true],
  ["src/modules/organizations/service.ts", "@/modules/identity/navigation", true],
  ["src/modules/identity/components/form.tsx", "@/modules/identity/navigation", true],
  ["src/modules/identity/service.ts", "@/modules/organizations", true],
  ["src/modules/identity/service.ts", "@/modules/organizations/service", false],

  // Infrastructure never depends on modules or the app.
  ["src/lib/logger.ts", "@/modules/identity", false],
  ["src/lib/logger.ts", "@/lib/env", true],
  ["src/lib/logger.ts", "@/lib/supabase/admin", false],
  ["src/lib/supabase/admin.ts", "@/lib/env", true],
  ["src/adapters/ai.ts", "@/modules/identity", false],

  // The proxy reaches modules through their public API only.
  ["src/proxy.ts", "@/modules/identity", true],
  ["src/proxy.ts", "@/modules/identity/service", false],
  ["src/proxy.ts", "@/lib/env", true],
  ["src/proxy.ts", "@/lib/supabase/admin", false],

  // Instrumentation hooks use shared infrastructure only.
  ["src/instrumentation.ts", "@/lib/monitoring/sentry", true],
  ["src/instrumentation-client.ts", "@/lib/env/public", true],
  ["src/instrumentation.ts", "@/modules/identity", false],

  // Domain code stays framework-free; packages like zod are fine.
  ["src/modules/identity/service.ts", "react", false],
  ["src/modules/identity/service.ts", "next/headers", false],
  ["src/modules/identity/repo.ts", "next/cache", false],
  ["src/modules/identity/service.ts", "zod", true],
  ["src/modules/identity/actions.ts", "next/cache", true],
];

describe("architecture boundaries", () => {
  it.each(cases)("%s importing %s → allowed: %s", async (file, source, allowed) => {
    const found = await violations(file, source);
    if (allowed) expect(found).toEqual([]);
    else expect(found.length).toBeGreaterThan(0);
  });
});
