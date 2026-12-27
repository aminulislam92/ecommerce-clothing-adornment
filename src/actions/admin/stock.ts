"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { logMovement, syncProductTotals } from "@/lib/order-stock";
import type { ActionResult } from "@/lib/action-result";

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
