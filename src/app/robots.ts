import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { isDemo, siteOrigin } from "@/lib/seo";

// /robots.txt — অ্যাডমিন, অ্যাকাউন্ট, কার্ট/চেকআউট আর API সার্চে যাবে না; ডেমোতে পুরো সাইট বন্ধ।
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  if (isDemo()) return { rules: { userAgent: "*", disallow: "/" } };
  const origin = await siteOrigin();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/account",
        "/cart",
        "/checkout",
        "/order/",
        "/api/",
        "/login",
        "/register",
        "/forgot-password",
        "/search",
        "/*?*sort=",
      ],
    },
    sitemap: `${origin}/sitemap.xml`,
  };
}
