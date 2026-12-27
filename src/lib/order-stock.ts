import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;
type Line = { variantId: string; quantity: number; title: string };

export class StockError extends Error {}

export type StockReason =
  | "SALE"
  | "CANCEL"
  | "RETURN"
  | "ORDER_EDIT"
  | "PRODUCT_EDIT"
  | "INITIAL"
  | "PURCHASE"
  | "ADJUST"
  | "DAMAGE"
  | "LOSS"
  | "COUNT";

/** খাতার লাইনের সাথে কী লেখা থাকবে */
export type StockRef = {
  reason: StockReason;
  orderId?: string | null;
  refId?: string | null;
  userId?: string | null;
  note?: string | null;
};

/** স্টক বদলের পরে খাতায় এক লাইন — after জানা, change দিয়ে before বের হয় */
export async function logMovement(
  tx: Tx,
  v: { id: string; productId: string; sku: string; label: string | null; stock: number },
  change: number,
  ref: StockRef,
) {
  if (change === 0) return null;
  const row = await tx.stockMovement.create({
    data: {
      variantId: v.id,
      productId: v.productId,
      sku: v.sku,
      label: v.label,
      change,
      before: v.stock - change,
      after: v.stock,
      reason: ref.reason,
      orderId: ref.orderId ?? null,
      refId: ref.refId ?? null,
      userId: ref.userId ?? null,
      note: ref.note ?? null,
    },
    select: { id: true },
  });
  return row.id;
}

const vSelect = { id: true, productId: true, sku: true, label: true, stock: true } as const;

/**
 * শর্তসহ স্টক কমানো — একই সময়ে দুজন শেষ পিস চাইলে একজনই পায়।
 * ফেরত দেয় খাতার লাইনগুলোর id — অর্ডার তৈরির পরে linkMovements দিয়ে অর্ডারের সাথে জোড়া হয়।
 */
export async function takeStock(tx: Tx, lines: Line[], ref: StockRef = { reason: "SALE" }) {
  const ids: string[] = [];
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
      select: vSelect,
    });
    const id = await logMovement(tx, v, -l.quantity, ref);
    if (id) ids.push(id);
    await syncProductTotals(tx, v.productId);
  }
  return ids;
}

/** অর্ডার তৈরির পরে খাতার লাইনে অর্ডার বসানো, আর বিক্রির মুহূর্তের কেনা দাম রেখে দেওয়া */
export async function linkOrderStock(tx: Tx, movementIds: string[], orderId: string) {
  if (movementIds.length)
    await tx.stockMovement.updateMany({ where: { id: { in: movementIds } }, data: { orderId } });
  await tx.$executeRaw`
    UPDATE "OrderItem" oi SET "unitCost" = v."costPrice"
    FROM "ProductVariant" v
    WHERE oi."orderId" = ${orderId} AND oi."variantId" = v."id" AND oi."unitCost" IS NULL`;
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
export async function returnStock(
  tx: Tx,
  items: { variantId: string | null; quantity: number }[],
  ref: StockRef,
) {
  for (const item of items) {
    if (!item.variantId) continue;
    const v = await tx.productVariant.update({
      where: { id: item.variantId },
      data: { stock: { increment: item.quantity } },
      select: vSelect,
    });
    await logMovement(tx, v, item.quantity, ref);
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
