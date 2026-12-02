import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Document uploads go through server actions; allow up to 10 MB files plus form overhead.
    serverActions: { bodySizeLimit: "11mb" },
  },
};

export default nextConfig;
