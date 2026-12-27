"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { findVariants, type VariantPick } from "@/lib/variant-search";
import { requirePermission } from "@/lib/dal";
import { logMovement, syncProductTotals } from "@/lib/order-stock";
import { validationError, type ActionResult } from "@/lib/action-result";
import { adjustSchema } from "@/validations/purchase";

const money = z
  .union([z.literal(""), z.null(), z.coerce.number()])
  .transform((v) => (v === "" || v === null ? null : v))
  .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v <= 9_999_999), "সঠিক দাম দিন");

const rowSchema = z.object({
  variantId: z.string().min(1).max(40),
  costPrice: money.optional(),
  // পেজ খোলার সময়ের স্টক আর এখন গুনে পাওয়া স্টক — পার্থক্যটাই বসানো হয়,
  // মাঝখানে বিক্রি হলে সেটা হারায় না
  expectedStock: z.coerce.number().int().min(0).optional(),
  stock: z.coerce.number().int("পূর্ণ সংখ্যা দিন").min(0, "০ বা বেশি").max(1_000_000).optional(),
});

/** কেনা দাম ও গোনা স্টক একসাথে — শুধু বদলানো সারিগুলো আসে */
export async function saveStockSheet(input: unknown): Promise<ActionResult<{ saved: number }>> {
  const user = await requirePermission("products:edit");
  const parsed = z.array(rowSchema).max(200).safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const i of parsed.error.issues) (fieldErrors[i.path.join(".")] ??= []).push(i.message);
    return { ok: false, error: "লাল ঘরগুলো ঠিক করুন", fieldErrors };
  }
  const rows = parsed.data;
  if (!rows.length) return { ok: true, message: "কিছু বদলায়নি", data: { saved: 0 } };

  const products = new Set<string>();
  try {
    await prisma.$transaction(async (tx) => {
      for (const r of rows) {
        const data: { costPrice?: string | null; stock?: { increment: number } } = {};
        if (r.costPrice !== undefined)
          data.costPrice = r.costPrice === null ? null : r.costPrice.toFixed(2);
        const delta =
          r.stock !== undefined && r.expectedStock !== undefined ? r.stock - r.expectedStock : 0;
        if (delta) data.stock = { increment: delta };
        if (!Object.keys(data).length) continue;
        const v = await tx.productVariant.update({
          where: { id: r.variantId },
          data,
          select: { id: true, productId: true, sku: true, label: true, stock: true },
        });
        // গণনায় কমে মাইনাস হলে শূন্যে
        if (v.stock < 0) {
          await tx.productVariant.update({ where: { id: v.id }, data: { stock: 0 } });
          await logMovement(tx, { ...v, stock: 0 }, delta - v.stock, {
            reason: "COUNT",
            userId: user.id,
          });
        } else if (delta) {
          await logMovement(tx, v, delta, { reason: "COUNT", userId: user.id });
        }
        products.add(v.productId);
      }
      for (const pid of products) await syncProductTotals(tx, pid);
    });
  } catch (e) {
    console.error("[stock] saveStockSheet", e);
    return {
      ok: false,
      error: "সেভ হয়নি — কোনো পণ্য এর মধ্যে মুছে গেছে কি? পেজ রিফ্রেশ করে আবার চেষ্টা করুন",
    };
  }
  updateTag("catalog");
  refresh();
  return {
    ok: true,
    message: `${rows.length.toLocaleString("bn-BD")}টি সারি সেভ হয়েছে`,
    data: { saved: rows.length },
  };
}

/** হাতে সমন্বয় — নষ্ট, হারানো, বা অন্য কারণে কম/বেশি (কারণ লিখতে হয়) */
export async function adjustStock(input: unknown): Promise<ActionResult> {
  const user = await requirePermission("inventory:manage");
  const p = adjustSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  const d = p.data;
  const change = d.reason === "ADJUST" ? d.quantity : -Math.abs(d.quantity);
  try {
    await prisma.$transaction(async (tx) => {
      // কমানোর বেলায় শর্তসহ — স্টকের চেয়ে বেশি কমানো যায় না
      const res = await tx.productVariant.updateMany({
        where: { id: d.variantId, ...(change < 0 ? { stock: { gte: -change } } : {}) },
        data: { stock: { increment: change } },
      });
      if (res.count === 0) {
        const v = await tx.productVariant.findUnique({
          where: { id: d.variantId },
          select: { stock: true },
        });
        throw new AdjustError(
          v ? `স্টকে আছে মাত্র ${v.stock.toLocaleString("bn-BD")}টি` : "পণ্য পাওয়া যায়নি",
        );
      }
      const v = await tx.productVariant.findUniqueOrThrow({
        where: { id: d.variantId },
        select: { id: true, productId: true, sku: true, label: true, stock: true },
      });
      await logMovement(tx, v, change, { reason: d.reason, userId: user.id, note: d.note || null });
      await syncProductTotals(tx, v.productId);
    });
  } catch (e) {
    if (e instanceof AdjustError)
      return { ok: false, error: "", fieldErrors: { quantity: [e.message] } };
    throw e;
  }
  updateTag("catalog");
  refresh();
  return {
    ok: true,
    message: `স্টক ${change > 0 ? "বাড়ানো" : "কমানো"} হয়েছে (${change > 0 ? "+" : "−"}${Math.abs(change).toLocaleString("bn-BD")})`,
  };
}

class AdjustError extends Error {}

export async function searchStockVariants(q: string): Promise<VariantPick[]> {
  await requirePermission("inventory:manage");
  return findVariants(q, 15);
}
