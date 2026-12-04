"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { NEXT_STATUS, ORDER_STATUSES, RESTOCK_STATUSES, STATUS_LABEL } from "@/lib/order-status";
import type { ActionResult } from "@/lib/action-result";
import { returnStock } from "@/lib/order-stock";

const schema = z.object({ id: z.string().min(1).max(40), status: z.enum(ORDER_STATUSES) });

export async function updateOrderStatus(id: string, status: string): Promise<ActionResult> {
  return changeStatus(id, status, null);
}

/** ফেরত পার্সেল হাতে পেলে — ভালো থাকলে স্টকে, নষ্ট হলে স্টকে না তুলে */
export async function receiveReturn(id: string, damaged: boolean): Promise<ActionResult> {
  return changeStatus(
    id,
    "RETURNED",
    damaged ? "পার্সেল ক্ষতিগ্রস্ত — স্টকে তোলা হয়নি" : null,
    !damaged,
  );
}

async function changeStatus(
  id: string,
  status: string,
  note: string | null,
  restockOverride?: boolean,
): Promise<ActionResult> {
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

  const restock = restockOverride ?? RESTOCK_STATUSES.includes(next);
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
      if (restock) await returnStock(tx, order.items);
      await tx.orderActivity.create({
        data: {
          orderId: order.id,
          kind: "STATUS_CHANGED",
          message: `${STATUS_LABEL[order.status]} → ${STATUS_LABEL[next]}${restock ? " (স্টক ফেরত)" : ""}${note ? ` — ${note}` : ""}`,
          userId: user.id,
        },
      });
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

const noteSchema = z.object({
  id: z.string().min(1).max(40),
  message: z.string().trim().min(1, "নোট লিখুন").max(1000),
});

/** মালিকের নিজের নোট — যেমন "বিকাশে ১৩০ টাকা অগ্রিম পেয়েছি", কাস্টমার দেখেন না */
export async function addOrderNote(id: string, message: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "orders:update")) return { ok: false, error: "অনুমতি নেই" };
  const parsed = noteSchema.safeParse({ id, message });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const exists = await prisma.order.count({ where: { id: parsed.data.id } });
  if (!exists) return { ok: false, error: "অর্ডার পাওয়া যায়নি" };
  await prisma.orderActivity.create({
    data: { orderId: parsed.data.id, kind: "NOTE", message: parsed.data.message, userId: user.id },
  });
  refresh();
  return { ok: true, message: "নোট যোগ হয়েছে" };
}
