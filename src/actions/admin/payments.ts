"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { formatBDT } from "@/lib/format";
import { MANUAL_METHODS, PAYMENT_LABEL } from "@/lib/payments";
import type { ActionResult } from "@/lib/action-result";

const schema = z.object({
  method: z.enum(MANUAL_METHODS),
  amount: z.coerce.number().positive("টাকার পরিমাণ লিখুন").max(10_000_000),
  trxId: z.string().trim().max(60).optional().default(""),
  note: z.string().trim().max(300).optional().default(""),
});

/** বিকাশ/নগদ/হাতে পাওয়া টাকা অর্ডারে যোগ — অগ্রিম বাড়ে, কুরিয়ারে তোলার টাকা কমে */
export async function addPayment(orderId: string, input: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "orders:update")) return { ok: false, error: "অনুমতি নেই" };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "ভুল তথ্য" };
  const { method, amount, trxId, note } = parsed.data;
  if (method !== "CASH" && !trxId) return { ok: false, error: "ট্রানজেকশন আইডি (TrxID) লিখুন" };

  try {
    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: { total: true, advancePaid: true, status: true },
      });
      if (!order) throw new Error("NOT_FOUND");
      if (order.status === "CANCELLED") throw new Error("CANCELLED");
      const paid = Number(order.advancePaid) + amount;
      if (paid > Number(order.total) + 0.001) throw new Error("TOO_MUCH");

      await tx.payment.create({
        data: {
          orderId,
          gateway: method,
          tranId: trxId || `manual-${randomUUID()}`,
          amount,
          status: "PAID",
          note: note || null,
          createdById: user.id,
        },
      });
      await tx.order.update({
        where: { id: orderId },
        data: {
          advancePaid: paid,
          ...(paid >= Number(order.total) - 0.001 ? { paymentStatus: "PAID" } : {}),
        },
      });
      await tx.orderActivity.create({
        data: {
          orderId,
          kind: "NOTE",
          userId: user.id,
          message: `পেমেন্ট যোগ: ${PAYMENT_LABEL[method]} ${formatBDT(amount)}${trxId ? ` (TrxID ${trxId})` : ""}${note ? ` — ${note}` : ""}`,
        },
      });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return { ok: false, error: "এই TrxID আগেই যোগ করা হয়েছে" };
    const msg = e instanceof Error ? e.message : "";
    if (msg === "TOO_MUCH") return { ok: false, error: "মোট বিলের চেয়ে বেশি টাকা যোগ করা যাবে না" };
    if (msg === "CANCELLED") return { ok: false, error: "বাতিল অর্ডারে পেমেন্ট যোগ করা যাবে না" };
    if (msg === "NOT_FOUND") return { ok: false, error: "অর্ডার পাওয়া যায়নি" };
    throw e;
  }
  refresh();
  return { ok: true, message: "পেমেন্ট যোগ হয়েছে" };
}

/** ভুল করে যোগ করা পেমেন্ট মুছুন — শুধু হাতে যোগ করা, শুধু অ্যাডমিন */
export async function removePayment(paymentId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "settings:manage")) return { ok: false, error: "অনুমতি নেই" };
  const p = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!p || !p.createdById) return { ok: false, error: "এই পেমেন্ট মোছা যাবে না" };
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({
      where: { id: p.orderId },
      select: { advancePaid: true },
    });
    await tx.payment.delete({ where: { id: p.id } });
    await tx.order.update({
      where: { id: p.orderId },
      data: {
        advancePaid: Math.max(0, Number(order.advancePaid) - Number(p.amount)),
        paymentStatus: "UNPAID",
      },
    });
    await tx.orderActivity.create({
      data: {
        orderId: p.orderId,
        kind: "EDITED",
        userId: user.id,
        message: `পেমেন্ট মোছা হয়েছে: ${PAYMENT_LABEL[p.gateway]} ${formatBDT(p.amount)}`,
      },
    });
  });
  refresh();
  return { ok: true, message: "পেমেন্ট মোছা হয়েছে" };
}
