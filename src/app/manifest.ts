import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getSite } from "@/lib/catalog";

// হোম স্ক্রিনে যোগ করলে অ্যাপের মতো খোলে — iPhone-এ পুশ নোটিফিকেশনের জন্য এটা লাগে
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  await connection();
  const site = await getSite();
  const icon = site.favicon ?? site.logo;
  return {
    name: site.name,
    short_name: site.name.slice(0, 12),
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "bn",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: icon
      ? [
          { src: icon, sizes: "192x192", purpose: "any" },
          { src: icon, sizes: "512x512", purpose: "any" },
        ]
      : [{ src: "/favicon.ico", sizes: "48x48", type: "image/x-icon" }],
  };
}
