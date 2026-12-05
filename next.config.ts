import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Drawings and photos in notes go through server actions.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
