import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import boundaries from "eslint-plugin-boundaries";

/**
 * Architecture layers (see docs/adr/0001-modular-monolith.md).
 *
 * Presentation:   src/app, src/components, src/modules/<m>/components
 * Application:    src/modules/<m>/actions.ts (and route handlers in src/app)
 * Domain:         src/modules/<m>/*.ts (service, policy, schemas, ...)
 * Infrastructure: src/modules/<m>/repo.ts, src/lib, src/adapters
 *
 * Modules talk to each other only through their public index.ts.
 * The Supabase secret-key client (src/lib/supabase/admin.ts) is reachable only from
 * repositories and adapters.
 *
 * Executable spec: tests/unit/architecture.test.ts. Change both together.
 * src/proxy.ts (Next.js proxy, formerly middleware) and the instrumentation hooks are classified
 * as files, not elements.
 */
export const boundaryElements = [
  { type: "app", pattern: "src/app", partialMatch: false },
  { type: "components", pattern: "src/components", partialMatch: false },
  { type: "types", pattern: "src/types", partialMatch: false },
  { type: "lib", pattern: "src/lib", partialMatch: false },
  { type: "adapters", pattern: "src/adapters", partialMatch: false },
  { type: "module", pattern: "src/modules/*", partialMatch: false, capture: ["module"] },
];

// File roles inside elements. Order matters: the first exclusive match wins.
export const boundaryFiles = [
  { category: "proxy", pattern: "src/proxy.ts", exclusive: true },
  // Next.js instrumentation hooks (error monitoring, ADR 0026). Like the proxy, files not elements.
  {
    category: "instrumentation",
    pattern: ["src/instrumentation.ts", "src/instrumentation-client.ts"],
    exclusive: true,
  },
  { category: "admin-client", pattern: "src/lib/supabase/admin.ts", exclusive: true },
  { category: "shared", pattern: "src/lib/**", exclusive: true },
  { category: "public", pattern: "src/modules/*/index.ts", exclusive: true },
  // A second public entry point for locale-aware navigation, kept apart from index.ts because
  // it pulls in code the proxy must not bundle. Unlike index.ts, the module's own UI uses it.
  { category: "navigation", pattern: "src/modules/*/navigation.ts", exclusive: true },
  { category: "ui", pattern: "src/modules/*/components/**", exclusive: true },
  { category: "actions", pattern: "src/modules/*/actions.ts", exclusive: true },
  {
    category: "repo",
    pattern: ["src/modules/*/repo.ts", "src/modules/*/repo/**"],
    exclusive: true,
  },
  { category: "domain", pattern: "src/modules/*/**", exclusive: true },
];

const el = (...types) => ({ element: { types } });
const mod = (category) => ({ element: { type: "module" }, file: { categories: category } });
const modPublic = mod(["public", "navigation"]);
const sameMod = (category) => ({
  element: { type: "module", captured: { module: "{{ from.element.captured.module }}" } },
  file: { categories: category },
});
const lib = { element: { type: "lib" }, file: { categories: "shared" } };
const adminClient = { element: { type: "lib" }, file: { categories: "admin-client" } };

export const boundaryPolicies = [
  // Only files under src/ are classified; package imports are governed by the
  // no-restricted-imports block below.

  // Request entry point: locale routing and, later, session refresh.
  { from: { file: { categories: "proxy" } }, allow: { to: [lib, modPublic, el("types")] } },

  // Error monitoring setup: shared infrastructure only, never modules.
  { from: { file: { categories: "instrumentation" } }, allow: { to: [lib, el("types")] } },

  // Presentation
  {
    from: el("app"),
    allow: {
      to: [el("app", "components", "types"), lib, modPublic, mod("ui"), mod("actions")],
    },
  },
  { from: el("components"), allow: { to: [el("components", "types"), lib] } },
  {
    from: mod("ui"),
    allow: {
      to: [
        sameMod("ui"),
        sameMod("actions"),
        sameMod("domain"),
        sameMod("navigation"),
        el("components", "types"),
        lib,
        modPublic,
      ],
    },
  },

  // Module entry point re-exports its own module only
  {
    from: modPublic,
    allow: {
      to: [
        sameMod("ui"),
        sameMod("actions"),
        sameMod("domain"),
        sameMod("navigation"),
        el("types"),
      ],
    },
  },

  // Application
  { from: mod("actions"), allow: { to: [sameMod("domain"), el("types"), lib, modPublic] } },

  // Domain
  {
    from: mod("domain"),
    allow: {
      to: [sameMod("domain"), sameMod("repo"), el("adapters", "types"), lib, modPublic],
    },
  },

  // Infrastructure
  {
    from: mod("repo"),
    allow: { to: [sameMod("repo"), sameMod("domain"), el("types"), lib, adminClient] },
  },
  { from: el("lib"), allow: { to: [lib, el("types")] } },
  { from: el("adapters"), allow: { to: [el("adapters", "lib", "types")] } },
  // Ambient type declarations may name a module's public types (e.g. next-intl's AppConfig).
  { from: el("types"), allow: { to: [el("types"), modPublic] } },

  // Inside a module, files import each other directly, never through their own index.ts.
  {
    from: [mod("ui"), mod("actions"), mod("domain"), mod("repo")],
    disallow: { to: sameMod("public") },
    message: "Import sibling files directly; index.ts is for other modules",
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      "boundaries/elements": boundaryElements,
      "boundaries/files": boundaryFiles,
      "boundaries/include": ["src/**/*"],
    },
    rules: {
      "boundaries/dependencies": [
        2,
        { default: "disallow", checkInternals: true, policies: boundaryPolicies },
      ],
      "boundaries/no-unknown-files": 2,
    },
  },
  {
    // Domain services, policies and repositories stay framework-free so they can be unit
    // tested and reused from route handlers, Server Actions and jobs alike.
    files: ["src/modules/*/*.ts", "src/modules/*/repo/**/*.ts", "src/adapters/**/*.ts"],
    // The i18n module is the framework binding for next-intl (routing, request config),
    // so it is exempt.
    ignores: ["src/modules/*/actions.ts", "src/modules/*/index.ts", "src/modules/i18n/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(react|react-dom|next)(/.*)?$",
              message: "Domain and infrastructure code may not import React or Next.js.",
            },
          ],
        },
      ],
    },
  },
  {
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  prettier,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "tests/fixtures/**"]),
]);

export default eslintConfig;
