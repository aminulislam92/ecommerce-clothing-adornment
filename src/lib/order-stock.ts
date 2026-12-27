import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;
type Line = { variantId: string; quantity: number; title: string };

export class StockError extends Error {}

/** শর্তসহ স্টক কমানো — একই সময়ে দুজন শেষ পিস চাইলে একজনই পায় */
export async function takeStock(tx: Tx, lines: Line[]) {
  for (const l of lines) {
    const res = await tx.productVariant.updateMany({
      where: { id: l.variantId, isActive: true, stock: { gte: l.quantity } },
      data: { stock: { decrement: l.quantity } },
    });
    if (res.count === 0) {
      const off = await tx.productVariant.count({ where: { id: l.variantId, isActive: false } });
      throw new StockError(
        off ? `"${l.title}" এখন বিক্রি বন্ধ রাখা আছে` : `"${l.title}" এর যথেষ্ট স্টক নেই`,
      );
    }
    const v = await tx.productVariant.findUniqueOrThrow({
      where: { id: l.variantId },
      select: { productId: true },
    });
    await syncProductTotals(tx, v.productId);
  }
}

/** পণ্যের মোট স্টক = চালু ভ্যারিয়েন্টগুলোর যোগফল (বন্ধগুলো বিক্রি হয় না) */
export async function syncProductTotals(tx: Tx, productId: string) {
  const agg = await tx.productVariant.aggregate({
    where: { productId, isActive: true },
    _sum: { stock: true },
  });
  await tx.product.update({
    where: { id: productId },
    data: { totalStock: agg._sum.stock ?? 0 },
  });
}

/** বাতিল/ফেরতে স্টক ফেরত — মুছে ফেলা ভ্যারিয়েন্ট বাদ */
export async function returnStock(tx: Tx, items: { variantId: string | null; quantity: number }[]) {
  for (const item of items) {
    if (!item.variantId) continue;
    const v = await tx.productVariant.update({
      where: { id: item.variantId },
      data: { stock: { increment: item.quantity } },
      select: { productId: true },
    });
    await syncProductTotals(tx, v.productId);
  }
}

/** অর্ডার নম্বর — একই নম্বর আগে থাকলে নতুন করে */
export async function uniqueOrderNumber(tx: Tx, generate: () => string) {
  let number = generate();
  for (let i = 0; i < 5 && (await tx.order.findUnique({ where: { orderNumber: number } })); i++)
    number = generate();
  return number;
}
