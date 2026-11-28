import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local Supabase redirects to 127.0.0.1 (supabase/config.jsonc site_url); allow
  // that origin to reach dev-only resources such as the HMR websocket.
  allowedDevOrigins: ["127.0.0.1"],
  experimental: {
    agentFeedback: true,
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
