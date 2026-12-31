"use server";

import { notifyOrder } from "@/lib/customer-notify";
import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { logMovement, syncProductTotals } from "@/lib/order-stock";
import { generateReturnNumber, RETURN_REASON_LABEL } from "@/lib/returns";
import { nestedValidationError, validationError, type ActionResult } from "@/lib/action-result";
import { createReturnSchema, receiveReturnSchema, refundSchema } from "@/validations/returns";

const id = z.string().min(1).max(40);
class ReturnError extends Error {}

async function staff() {
  const user = await getCurrentUser();
  return user && can(user.role, "orders:update") ? user : null;
}

/** এই অর্ডারের প্রতিটি লাইনের কতটা এর মধ্যে ফেরতে আছে (বাতিল বাদে) */
async function alreadyReturned(orderId: string) {
  const rows = await prisma.orderReturnItem.groupBy({
    by: ["orderItemId"],
    where: { ret: { orderId, status: { not: "CANCELLED" } } },
    _sum: { quantity: true },
  });
  return new Map(rows.map((r) => [r.orderItemId, r._sum.quantity ?? 0]));
}

export async function createReturn(
  orderId: string,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const user = await staff();
  if (!user) return { ok: false, error: "অনুমতি নেই" };
  if (!id.safeParse(orderId).success) return { ok: false, error: "ভুল তথ্য" };
  const p = createReturnSchema.safeParse(input);
  if (!p.success) return nestedValidationError(p.error);
  const d = p.data;
  const lines = d.items.filter((i) => i.quantity > 0);
  if (!lines.length) return { ok: false, error: "কোন পণ্য কতগুলো ফেরত আসছে, লিখুন" };

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });
  if (!order) return { ok: false, error: "অর্ডার পাওয়া যায়নি" };
  if (order.status !== "DELIVERED")
    return { ok: false, error: "শুধু ডেলিভারি হওয়া অর্ডারে ফেরত/বদল নেওয়া যায়" };
  const used = await alreadyReturned(orderId);
  const fieldErrors: Record<string, string[]> = {};
  for (const [i, l] of d.items.entries()) {
    if (l.quantity <= 0) continue;
    const item = order.items.find((x) => x.id === l.orderItemId);
    if (!item) return { ok: false, error: "অর্ডারের লাইন মিলছে না — পেজ রিফ্রেশ করুন" };
    const left = item.quantity - (used.get(item.id) ?? 0);
    if (l.quantity > left)
      fieldErrors[`items.${i}.quantity`] = [
        left ? `সর্বোচ্চ ${left.toLocaleString("bn-BD")}টি` : "এটা আগেই পুরোটা ফেরতে আছে",
      ];
  }
  if (Object.keys(fieldErrors).length) return { ok: false, error: "লাল ঘর ঠিক করুন", fieldErrors };

  const created = await prisma.$transaction(async (tx) => {
    let number = generateReturnNumber();
    for (let i = 0; i < 5 && (await tx.orderReturn.findUnique({ where: { number } })); i++)
      number = generateReturnNumber();
    const ret = await tx.orderReturn.create({
      data: {
        number,
        orderId,
        type: d.type,
        reason: d.reason,
        note: d.note || null,
        shippingCost: d.shippingCost.toFixed(2),
        createdById: user.id,
        items: {
          create: lines.map((l) => {
            const item = order.items.find((x) => x.id === l.orderItemId)!;
            return {
              orderItemId: item.id,
              variantId: item.variantId,
              title: item.productName,
              label: item.variantInfo,
              quantity: l.quantity,
              unitPrice: item.unitPrice,
            };
          }),
        },
      },
      select: { id: true, number: true },
    });
    await tx.orderActivity.create({
      data: {
        orderId,
        kind: "NOTE",
        message: `${d.type === "EXCHANGE" ? "বদল" : "ফেরত"} ${ret.number} — ${RETURN_REASON_LABEL[d.reason]}, ${lines.reduce((s, l) => s + l.quantity, 0)}টি পণ্য`,
        userId: user.id,
      },
    });
    return ret;
  });
  refresh();
  return { ok: true, message: `${created.number} তৈরি হয়েছে`, data: { id: created.id } };
}

/** পণ্য হাতে পেলে — ভালো অবস্থার গুলো স্টকে, নষ্টগুলো না */
export async function receiveCustomerReturn(
  returnId: string,
  input: unknown,
): Promise<ActionResult> {
  const user = await staff();
  if (!user) return { ok: false, error: "অনুমতি নেই" };
  if (!id.safeParse(returnId).success) return { ok: false, error: "ভুল তথ্য" };
  const p = receiveReturnSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  try {
    const restocked = await prisma.$transaction(async (tx) => {
      // শর্তসহ — দুজন একসাথে চাপলেও স্টকে দুবার উঠবে না
      const claimed = await tx.orderReturn.updateMany({
        where: { id: returnId, status: "REQUESTED" },
        data: { status: "RECEIVED", receivedAt: new Date() },
      });
      if (claimed.count === 0) throw new ReturnError("এটা এর মধ্যে রিসিভ হয়ে গেছে বা বাতিল");
      const ret = await tx.orderReturn.findUniqueOrThrow({
        where: { id: returnId },
        include: { items: true },
      });
      let units = 0;
      const products = new Set<string>();
      for (const item of ret.items) {
        const cond = p.data.items.find((i) => i.itemId === item.id)?.condition;
        if (!cond) throw new ReturnError("প্রতিটি পণ্যের অবস্থা বাছাই করুন");
        await tx.orderReturnItem.update({ where: { id: item.id }, data: { condition: cond } });
        if (cond !== "RESELLABLE" || !item.variantId) continue;
        const v = await tx.productVariant.update({
          where: { id: item.variantId },
          data: { stock: { increment: item.quantity } },
          select: { id: true, productId: true, sku: true, label: true, stock: true },
        });
        await logMovement(tx, v, item.quantity, {
          reason: "RETURN",
          orderId: ret.orderId,
          refId: ret.id,
          userId: user.id,
          note: ret.number,
        });
        products.add(v.productId);
        units += item.quantity;
      }
      for (const pid of products) await syncProductTotals(tx, pid);
      // বদলের অর্ডার আগেই তোলা হয়ে থাকলে শেষ
      if (ret.type === "EXCHANGE" && ret.exchangeOrderId)
        await tx.orderReturn.update({ where: { id: ret.id }, data: { status: "CLOSED" } });
      await tx.orderActivity.create({
        data: {
          orderId: ret.orderId,
          kind: "NOTE",
          message: `${ret.number}: পণ্য হাতে এসেছে${units ? ` — ${units}টি স্টকে উঠেছে` : " — নষ্ট, স্টকে ওঠেনি"}`,
          userId: user.id,
        },
      });
      return units;
    });
    updateTag("catalog");
    refresh();
    return {
      ok: true,
      message: restocked
        ? `রিসিভ হয়েছে — ${restocked.toLocaleString("bn-BD")}টি স্টকে ফিরেছে`
        : "রিসিভ হয়েছে — স্টকে তোলা হয়নি",
    };
  } catch (e) {
    if (e instanceof ReturnError) return { ok: false, error: e.message };
    throw e;
  }
}

/** কাস্টমারকে টাকা ফেরত — পণ্য হাতে আসার পরে হলে ফেরতটা শেষ */
export async function recordRefund(returnId: string, input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (!user) return { ok: false, error: "অনুমতি নেই" };
  if (!id.safeParse(returnId).success) return { ok: false, error: "ভুল তথ্য" };
  const p = refundSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  const ret = await prisma.orderReturn.findUnique({
    where: { id: returnId },
    include: { items: true, order: { select: { total: true } } },
  });
  if (!ret || ret.status === "CANCELLED") return { ok: false, error: "ফেরত পাওয়া যায়নি" };
  if (ret.type !== "RETURN") return { ok: false, error: "বদলে টাকা ফেরত হয় না — বদলের অর্ডার তুলুন" };
  if (Number(ret.refundAmount) > 0) return { ok: false, error: "টাকা ফেরত আগেই লেখা হয়েছে" };
  const max = Number(ret.order.total);
  if (p.data.amount > max)
    return {
      ok: false,
      error: "",
      fieldErrors: { amount: [`অর্ডারের মোট ৳${max.toLocaleString("bn-BD")}-এর বেশি নয়`] },
    };
  await prisma.$transaction([
    prisma.orderReturn.update({
      where: { id: returnId },
      data: {
        refundAmount: p.data.amount.toFixed(2),
        refundMethod: p.data.method,
        refundedAt: new Date(),
        ...(ret.status === "RECEIVED" ? { status: "CLOSED" } : {}),
      },
    }),
    prisma.orderActivity.create({
      data: {
        orderId: ret.orderId,
        kind: "NOTE",
        message: `${ret.number}: ৳${p.data.amount.toLocaleString("bn-BD")} টাকা ফেরত দেওয়া হয়েছে`,
        userId: user.id,
      },
    }),
  ]);
  refresh();
  await notifyOrder(ret.orderId, "REFUNDED", { amount: p.data.amount }).catch(() => 0);
  return { ok: true, message: `৳${p.data.amount.toLocaleString("bn-BD")} টাকা ফেরত লেখা হয়েছে` };
}

export async function closeReturn(returnId: string): Promise<ActionResult> {
  const user = await staff();
  if (!user) return { ok: false, error: "অনুমতি নেই" };
  if (!id.safeParse(returnId).success) return { ok: false, error: "ভুল তথ্য" };
  const r = await prisma.orderReturn.updateMany({
    where: { id: returnId, status: "RECEIVED" },
    data: { status: "CLOSED" },
  });
  if (!r.count) return { ok: false, error: "পণ্য হাতে আসার পরে শেষ করা যায়" };
  refresh();
  return { ok: true, message: "শেষ হয়েছে" };
}

export async function cancelReturn(returnId: string): Promise<ActionResult> {
  const user = await staff();
  if (!user) return { ok: false, error: "অনুমতি নেই" };
  if (!id.safeParse(returnId).success) return { ok: false, error: "ভুল তথ্য" };
  const r = await prisma.orderReturn.updateMany({
    where: { id: returnId, status: "REQUESTED" },
    data: { status: "CANCELLED" },
  });
  if (!r.count) return { ok: false, error: "পণ্য হাতে আসার পরে বাতিল করা যায় না" };
  refresh();
  return { ok: true, message: "ফেরত বাতিল হয়েছে" };
}
