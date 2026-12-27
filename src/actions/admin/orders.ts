"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { ORDER_STATUSES, STATUS_LABEL } from "@/lib/order-status";
import { transitionOrder } from "@/lib/order-transition";
import type { ActionResult } from "@/lib/action-result";

const schema = z.object({ id: z.string().min(1).max(40), status: z.enum(ORDER_STATUSES) });

export async function updateOrderStatus(id: string, status: string): Promise<ActionResult> {
  return changeStatus(id, status, null);
}

/** ফেরত পার্সেল হাতে পেলে — ভালো থাকলে স্টকে, নষ্ট হলে স্টকে না তুলে; কুরিয়ারের ফেরত চার্জ লাভ-ক্ষতিতে যায় */
export async function receiveReturn(
  id: string,
  damaged: boolean,
  returnCharge?: number,
): Promise<ActionResult> {
  const charge = Number(returnCharge ?? 0);
  if (!Number.isFinite(charge) || charge < 0 || charge > 100_000)
    return { ok: false, error: "ফেরত চার্জ সঠিক দিন" };
  const res = await changeStatus(
    id,
    "RETURNED",
    [
      damaged ? "পার্সেল ক্ষতিগ্রস্ত — স্টকে তোলা হয়নি" : null,
      charge ? `কুরিয়ারের ফেরত চার্জ ৳${charge}` : null,
    ]
      .filter(Boolean)
      .join(" · ") || null,
    !damaged,
  );
  if (res.ok && charge)
    await prisma.order.update({ where: { id }, data: { returnCharge: charge.toFixed(2) } });
  return res;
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
  const res = await transitionOrder({
    orderId: parsed.data.id,
    next: parsed.data.status,
    userId: user.id,
    note,
    restock: restockOverride,
  });
  if (!res.ok) return res;
  refresh();
  return { ok: true, message: `অর্ডার এখন "${STATUS_LABEL[parsed.data.status]}"` };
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
