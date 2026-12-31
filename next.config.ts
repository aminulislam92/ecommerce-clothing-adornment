import type { NextConfig } from "next";
import { HTML_LIMITED_BOT_UA_RE } from "next/dist/shared/lib/router/utils/html-bots";

// সব পাতায় নিরাপত্তার হেডার
const securityHeaders = [
  // ব্রাউজার ফাইলের ধরন আন্দাজ করবে না
  { key: "X-Content-Type-Options", value: "nosniff" },
  // অন্য সাইট আমাদের পাতা iframe-এ ঢুকিয়ে ক্লিক চুরি করতে পারবে না
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  // অন্য সাইটে গেলে শুধু ডোমেইন যায়, পুরো ঠিকানা (অর্ডার নম্বর ইত্যাদি) নয়
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  // একবার https-এ এলে এক বছর শুধু https (http-এ ব্রাউজার এটা মানে না)
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // সার্চ ইঞ্চিনের জন্য description/canonical একদম শুরুর <head>-এ (সাধারণ ভিজিটরের জন্য আগের মতো স্ট্রিম)।
  // Next নিজের তালিকায় Googlebot রাখে না — JS চালায় বলে; তবু শুরুর HTML-এ থাকা নিরাপদ।
  htmlLimitedBots: new RegExp(`${HTML_LIMITED_BOT_UA_RE.source}|Googlebot`),
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // অ্যাডমিন কখনো সার্চে নয়
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
  // cPanel-এ ডেপ্লয়ের জন্য: শুধু দরকারি ফাইলসহ .next/standalone তৈরি হবে
  output: "standalone",
  // ছবি দিয়ে খোঁজা: সার্ভারের মডেল-ইঞ্জিন বান্ডেলে নয়, node_modules থেকে
  serverExternalPackages: ["onnxruntime-node"],
  // শুধু লিনাক্স x64-এর CPU লাইব্রেরি — Windows/Mac/ARM আর GPU (CUDA ~২৭০ MB) সার্ভারে লাগে না
  outputFileTracingIncludes: {
    "*": [
      "node_modules/onnxruntime-node/bin/napi-v*/linux/x64/libonnxruntime.so.1",
      "node_modules/onnxruntime-node/bin/napi-v*/linux/x64/libonnxruntime_providers_shared.so",
    ],
  },
  outputFileTracingExcludes: {
    "*": [
      "node_modules/onnxruntime-node/bin/napi-v*/darwin/**",
      "node_modules/onnxruntime-node/bin/napi-v*/win32/**",
      "node_modules/onnxruntime-node/bin/napi-v*/linux/arm64/**",
      "node_modules/onnxruntime-node/bin/napi-v*/linux/x64/libonnxruntime_providers_cuda.so",
      "node_modules/onnxruntime-node/bin/napi-v*/linux/x64/libonnxruntime_providers_tensorrt.so",
      "node_modules/onnxruntime-web/**",
      "public/models/**",
      "public/vendor/**",
    ],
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
