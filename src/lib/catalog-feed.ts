import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSite } from "@/lib/catalog";
import { regularPrice, unitPrice } from "@/lib/pricing";

// ফেসবুক/ইনস্টাগ্রাম ক্যাটালগ (Commerce Manager → Data feed)। প্রতিটি সাইজ/রঙ আলাদা আইটেম,
// একই পণ্যের সব ভ্যারিয়েন্ট item_group_id দিয়ে এক গ্রুপে। g:id = ভ্যারিয়েন্ট আইডি — পিক্সেলের
// content_ids-ও তাই, ফলে ডাইনামিক বিজ্ঞাপনে মিলে যায়।

const esc = (v: string) =>
  v
    // XML-এ অচল কন্ট্রোল অক্ষর বাদ
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const money = (n: number) => `${n.toFixed(2)} BDT`;
const abs = (origin: string, url: string) =>
  /^https?:\/\//.test(url) ? url : `${origin}${url.startsWith("/") ? "" : "/"}${url}`;

export async function buildFacebookFeed(origin: string): Promise<string> {
  "use cache";
  cacheTag("catalog");
  cacheTag("settings");
  cacheLife("hours");
  const [site, products] = await Promise.all([
    getSite(),
    prisma.product.findMany({
      where: { isActive: true, variants: { some: {} } },
      orderBy: { createdAt: "desc" },
      take: 5000,
      select: {
        id: true,
        name: true,
        nameBn: true,
        slug: true,
        description: true,
        basePrice: true,
        salePrice: true,
        category: { select: { name: true, nameBn: true } },
        brand: { select: { name: true } },
        images: { orderBy: { position: "asc" }, take: 10, select: { url: true } },
        variants: {
          where: { isActive: true },
          orderBy: [{ position: "asc" }, { id: "asc" }],
          select: {
            id: true,
            color: true,
            size: true,
            label: true,
            price: true,
            salePrice: true,
            stock: true,
            image: true,
          },
        },
      },
    }),
  ]);
  const items: string[] = [];
  for (const p of products) {
    if (p.images.length === 0) continue; // ছবি ছাড়া ফেসবুক নেয় না
    const title = (p.nameBn || p.name).slice(0, 150);
    const desc = (p.description?.replace(/\s+/g, " ").trim() || title).slice(0, 5000);
    const [img, ...more] = p.images.map((i) => abs(origin, i.url));
    const link = `${origin}/product/${p.slug}`;
    for (const v of p.variants) {
      const base = regularPrice(v, p);
      const price = unitPrice(v, p);
      const sale = price < base ? price : null;
      const fields: [string, string | null][] = [
        ["g:id", v.id],
        ["g:item_group_id", p.id],
        ["g:title", [title, v.label].filter(Boolean).join(" - ").slice(0, 200)],
        ["g:description", desc],
        ["g:link", `${link}?v=${v.id}`],
        ["g:image_link", v.image ? abs(origin, v.image) : img],
        ["g:availability", v.stock > 0 ? "in stock" : "out of stock"],
        ["g:inventory", String(Math.max(0, v.stock))],
        ["g:condition", "new"],
        ["g:price", money(base)],
        ["g:sale_price", sale !== null ? money(sale) : null],
        ["g:brand", (p.brand?.name || site.name).slice(0, 100)],
        ["g:product_type", p.category.nameBn || p.category.name],
        ["g:color", v.color],
        ["g:size", v.size],
      ];
      items.push(
        `<item>${fields
          .filter(([, val]) => val)
          .map(([k, val]) => `<${k}>${esc(val!)}</${k}>`)
          .join("")}${more
          .slice(0, 9)
          .map((u) => `<g:additional_image_link>${esc(u)}</g:additional_image_link>`)
          .join("")}</item>`,
      );
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0"><channel><title>${esc(site.name)}</title><link>${esc(origin)}</link><description>${esc(site.name)} — পণ্যের তালিকা</description>
${items.join("\n")}
</channel></rss>`;
}
