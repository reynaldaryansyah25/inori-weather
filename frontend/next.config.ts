import type { NextConfig } from "next";

const config: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  devIndicators: false,
  async rewrites() {
    const backend = process.env.BACKEND_URL || "http://127.0.0.1:8000";
    const routes = ["auth", "weather", "users"];
    return routes.map((group) => ({
      source: `/api/${group}/:path*`,
      destination: `${backend}/api/${group}/:path*`,
    }));
  },
};

export default config;
