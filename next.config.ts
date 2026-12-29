import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Club crests are up to 2 MB (lib/onboarding/crest.ts), plus form overhead.
    serverActions: { bodySizeLimit: "3mb" },
    // Pages just visited are kept in the browser for 30 s, so going back is
    // instant (TJ, 2026-12-29). Every save empties them (lib/supabase/visited-pages.ts),
    // as do switching team or season and signing out (they change cookies).
    staleTimes: { dynamic: 30, static: 30 },
  },
  // No other site may show Regia's pages inside a frame (clickjacking).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
