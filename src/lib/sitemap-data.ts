import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCategoryTree, type CategoryNode } from "@/lib/catalog";
import { PAGE_SLUGS } from "@/lib/pages";

// সাইটম্যাপে যা যাবে — চালু থাকা পণ্য (প্রথম ৩টা ছবিসহ), ক্যাটাগরি, তথ্যের পেজ।
// পণ্য বা সেটিংস বদলালে "catalog" ট্যাগে খালি হয়।
export async function sitemapData() {
  "use cache";
  cacheTag("catalog");
  cacheLife("hours");
  const [products, tree] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { updatedAt: "desc" },
      take: 45000, // গুগলের সীমা ৫০,০০০ লিংক
      select: {
        slug: true,
        updatedAt: true,
        images: { orderBy: { position: "asc" }, take: 3, select: { url: true } },
      },
    }),
    getCategoryTree(),
  ]);
  const flat = (n: CategoryNode[]): string[] => n.flatMap((c) => [c.slug, ...flat(c.children)]);
  return {
    products: products.map((p) => ({
      slug: p.slug,
      updatedAt: p.updatedAt,
      images: p.images.map((i) => i.url),
    })),
    categories: flat(tree),
    pages: [...PAGE_SLUGS],
    lastProductUpdate: products[0]?.updatedAt ?? null,
  };
}
