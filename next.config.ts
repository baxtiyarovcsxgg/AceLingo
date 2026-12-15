import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { parseServerEnv } from "./src/lib/env/schema";
import { staticSecurityHeaders } from "./src/lib/security/headers";

// Fail `next build` and `next dev` at once when a variable is missing or malformed,
// instead of failing on the first request in production.
parseServerEnv(process.env);

const nextConfig: NextConfig = {
  cacheComponents: true,
  poweredByHeader: false,
  async headers() {
    const https = (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https:");
    return [{ source: "/:path*", headers: staticSecurityHeaders({ https }) }];
  },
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
