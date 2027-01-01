import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: "21mb" }, // allows 20 MB PDF uploads through admin forms
  },
};

export default nextConfig;
