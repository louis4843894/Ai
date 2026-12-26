import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Playwright must never attach to an organizer's running dev server.
  distDir: process.env.GROUP_BUY_E2E === "1" ? ".next/e2e" : ".next",
  experimental: {
    agentUpgrade: "security",
  },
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
