import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["@google-cloud/text-to-speech"],
  experimental: {
    reactCompiler: true,
  },
};
export default nextConfig;
