import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { parseServerEnv } from "./src/lib/env/schema";

// Fail `next build` and `next dev` at once when a variable is missing or malformed,
// instead of failing on the first request in production.
parseServerEnv(process.env);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const withNextIntl = createNextIntlPlugin("./src/modules/i18n/request.ts");

export default withNextIntl(nextConfig);
