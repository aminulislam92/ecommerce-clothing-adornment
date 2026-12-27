import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { unitPrice } from "@/lib/pricing";
import { variantLabel } from "@/lib/cart";

export type PickableVariant = {
  variantId: string;
  title: string;
  variantInfo: string | null;
  sku: string;
  price: number;
  stock: number;
  image: string | null;
};

/** অর্ডারে যোগ করার মতো ভ্যারিয়েন্ট — এখনকার দাম ও স্টকসহ */
export async function findPickableVariants(where: Prisma.ProductVariantWhereInput, take = 20) {
  const variants = await prisma.productVariant.findMany({
    // বন্ধ করা ভ্যারিয়েন্ট নতুন অর্ডারে যোগ হয় না
    where: { AND: [where, { isActive: true }] },
    orderBy: [{ product: { name: "asc" } }, { sku: "asc" }],
    take,
    include: {
      product: {
        select: {
          name: true,
          nameBn: true,
          basePrice: true,
          salePrice: true,
          images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
        },
      },
    },
  });
  return variants.map((v): PickableVariant => ({
    variantId: v.id,
    title: v.product.nameBn || v.product.name,
    variantInfo: variantLabel(v),
    sku: v.sku,
    price: unitPrice(v, v.product),
    stock: v.stock,
    image: v.product.images[0]?.url ?? null,
  }));
}

export function searchVariantsByIds(ids: string[]) {
  return findPickableVariants({ id: { in: ids }, product: { isActive: true } }, 100);
}
