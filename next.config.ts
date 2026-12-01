import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* hide the Next.js dev badge (bottom-left) */
  devIndicators: false,
  /* config options here */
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
