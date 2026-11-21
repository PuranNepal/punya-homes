import type { NextConfig } from "next";

// Ruling (Phase 1): cacheComponents is off. Mode and compliance settings must be
// read at request time (runtime env), not baked in at build time.
const nextConfig: NextConfig = {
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
