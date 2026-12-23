import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  devIndicators: false, // no Next.js badge on screen (globals.css hides its error badge too)
  serverExternalPackages: ["better-sqlite3", "tesseract.js", "sharp"],
  // Allow opening the dev server from a phone on the same Wi-Fi or through a tunnel
  allowedDevOrigins: ["*.trycloudflare.com", "*.ngrok-free.app", "192.168.*.*", "10.*.*.*"],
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