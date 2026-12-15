import { defineConfig } from "vitest/config";

/** Tests that need the local Supabase stack (`pnpm db:start`); CI runs them after db:reset. */
export default defineConfig({
  test: {
    include: ["tests/integration/**/*.test.ts"],
    environment: "node",
    testTimeout: 60_000,
    fileParallelism: false,
  },
});
