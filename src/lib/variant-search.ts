import { prisma } from "@/lib/prisma";

export type VariantPick = {
  variantId: string;
  title: string;
  label: string | null;
  sku: string;
  stock: number;
  costPrice: number | null;
  image: string | null;
};

/** অ্যাডমিনের ভেতরের খোঁজা — নাম, SKU, বারকোড বা ভ্যারিয়েন্টের লেখা (বন্ধগুলোও আসে) */
export async function findVariants(q: string, take = 25): Promise<VariantPick[]> {
  const term = String(q ?? "")
    .trim()
    .slice(0, 60);
  if (term.length < 2) return [];
  const rows = await prisma.productVariant.findMany({
    where: {
      OR: [
        { sku: { contains: term.toUpperCase() } },
        { barcode: term },
        { label: { contains: term, mode: "insensitive" } },
        { product: { name: { contains: term, mode: "insensitive" } } },
        { product: { nameBn: { contains: term } } },
      ],
    },
    orderBy: [{ product: { name: "asc" } }, { position: "asc" }],
    take,
    select: {
      id: true,
      sku: true,
      label: true,
      stock: true,
      costPrice: true,
      product: {
        select: {
          name: true,
          nameBn: true,
          images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
        },
      },
    },
  });
  return rows.map((v) => ({
    variantId: v.id,
    title: v.product.nameBn || v.product.name,
    label: v.label,
    sku: v.sku,
    stock: v.stock,
    costPrice: v.costPrice === null ? null : Number(v.costPrice),
    image: v.product.images[0]?.url ?? null,
  }));
}
