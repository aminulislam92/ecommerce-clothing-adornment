import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cPanel-এ ডেপ্লয়ের জন্য: শুধু দরকারি ফাইলসহ .next/standalone তৈরি হবে
  output: "standalone",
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
