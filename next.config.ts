import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Drawings and photos in notes go through server actions.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  // The notification service worker should always be the latest copy.
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }] }];
  },
};

export default nextConfig;
