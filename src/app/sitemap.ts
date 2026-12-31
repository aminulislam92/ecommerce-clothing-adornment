import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { sitemapData } from "@/lib/sitemap-data";
import { absUrl, isDemo, siteOrigin } from "@/lib/seo";

// /sitemap.xml — Search Console-এ এই লিংক দিলে গুগল সব পণ্য আর ক্যাটাগরি খুঁজে পায়।
// ঠিকানা অনুরোধের ডোমেইন থেকে, তাই একই কোডে প্রতিটা দোকানের নিজের ডোমেইন।
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  if (isDemo()) return [];
  const [origin, d] = await Promise.all([siteOrigin(), sitemapData()]);
  const u = (path: string) => absUrl(origin, path);
  const latest = d.lastProductUpdate ?? undefined;
  return [
    { url: u("/"), lastModified: latest, changeFrequency: "daily", priority: 1 },
    { url: u("/products"), lastModified: latest, changeFrequency: "daily", priority: 0.9 },
    ...d.categories.map((slug) => ({
      url: u(`/category/${slug}`),
      lastModified: latest,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...d.products.map((p) => ({
      url: u(`/product/${p.slug}`),
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
      ...(p.images.length ? { images: p.images.map((i) => absUrl(origin, i)) } : {}),
    })),
    ...d.pages.map((slug) => ({
      url: u(`/page/${slug}`),
      changeFrequency: "monthly" as const,
      priority: 0.3,
    })),
    { url: u("/track-order"), changeFrequency: "monthly", priority: 0.3 },
  ];
}
