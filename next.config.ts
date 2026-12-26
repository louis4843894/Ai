import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Playwright must never attach to an organizer's running dev server.
  distDir: process.env.GROUP_BUY_E2E === "1" ? ".next/e2e" : ".next",
  experimental: {
    agentUpgrade: "security",
  },
  poweredByHeader: false,
  headers: () => [
    {
      source: "/:path*",
      headers: [
        // No other site may frame these pages: an order page changes data without asking for a login.
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
    {
      // These pages are only for people who were given the link, so keep them out of search engines.
      source: "/:page(g|groups|orders)/:path*",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    },
  ],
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

export default nextConfig;
