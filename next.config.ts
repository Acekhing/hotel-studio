import type { NextConfig } from "next";

// Every screen in this app is per-user and request-time (auth + live stock),
// so Cache Components / partial prefetching are intentionally left off.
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
