"use server";

import { z } from "zod";
import { getProduct } from "@/lib/catalog";

/** কার্ডের কার্ট বোতাম — সাইজ/রং বাছাইয়ের প্যানেলের ডাটা (পণ্যের পাতার একই ক্যাশ) */
export async function quickAddData(slug: string) {
  const s = z.string().min(1).max(200).safeParse(slug);
  if (!s.success) return null;
  const p = await getProduct(s.data);
  if (!p) return null;
  return {
    title: p.nameBn || p.name,
    slug: p.slug,
    image: p.images[0]?.url ?? null,
    attributes: p.attributes,
    variants: p.variants.map(({ id, label, options, price, compareAt, stock, image }) => ({
      id,
      label,
      options,
      price,
      compareAt,
      stock,
      image,
    })),
  };
}

export type QuickAddData = NonNullable<Awaited<ReturnType<typeof quickAddData>>>;
