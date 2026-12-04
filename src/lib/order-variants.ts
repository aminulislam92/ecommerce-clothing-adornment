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
    where,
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
    price: unitPrice(v.price === null ? null : Number(v.price), {
      basePrice: Number(v.product.basePrice),
      salePrice: v.product.salePrice === null ? null : Number(v.product.salePrice),
    }),
    stock: v.stock,
    image: v.product.images[0]?.url ?? null,
  }));
}

export function searchVariantsByIds(ids: string[]) {
  return findPickableVariants({ id: { in: ids }, product: { isActive: true } }, 100);
}
