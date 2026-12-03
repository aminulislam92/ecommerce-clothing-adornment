"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { NEXT_STATUS, ORDER_STATUSES, RESTOCK_STATUSES, STATUS_LABEL } from "@/lib/order-status";
import type { ActionResult } from "@/lib/action-result";

const schema = z.object({ id: z.string().min(1).max(40), status: z.enum(ORDER_STATUSES) });

export async function updateOrderStatus(id: string, status: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "orders:update")) return { ok: false, error: "অনুমতি নেই" };
  const parsed = schema.safeParse({ id, status });
  if (!parsed.success) return { ok: false, error: "ভুল অনুরোধ" };
  const next = parsed.data.status;

  const order = await prisma.order.findUnique({
    where: { id: parsed.data.id },
    include: { items: { select: { variantId: true, quantity: true } } },
  });
  if (!order) return { ok: false, error: "অর্ডার পাওয়া যায়নি" };
  if (!NEXT_STATUS[order.status].includes(next))
    return {
      ok: false,
      error: `"${STATUS_LABEL[order.status]}" থেকে "${STATUS_LABEL[next]}" করা যায় না`,
    };

  const restock = RESTOCK_STATUSES.includes(next);
  try {
    await prisma.$transaction(async (tx) => {
      // শর্তসহ আপডেট — দুই ট্যাবে একসাথে চাপলেও স্টক দুবার ফেরত যাবে না
      const changed = await tx.order.updateMany({
        where: { id: order.id, status: order.status },
        data: {
          status: next,
          ...(next === "DELIVERED" && order.paymentMethod === "COD"
            ? { paymentStatus: "PAID" }
            : {}),
        },
      });
      if (changed.count === 0) throw new Error("STALE");
      if (restock) {
        for (const item of order.items) {
          if (!item.variantId) continue; // পণ্য মুছে ফেলা হয়েছে
          const v = await tx.productVariant.update({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } },
            select: { productId: true },
          });
          await tx.product.update({
            where: { id: v.productId },
            data: { totalStock: { increment: item.quantity } },
          });
        }
      }
    });
  } catch (e) {
    if (e instanceof Error && e.message === "STALE")
      return { ok: false, error: "অর্ডারটি এর মধ্যে বদলে গেছে — পেজ রিফ্রেশ করুন" };
    throw e;
  }

  if (restock) updateTag("catalog");
  refresh();
  return { ok: true, message: `অর্ডার এখন "${STATUS_LABEL[next]}"` };
}
