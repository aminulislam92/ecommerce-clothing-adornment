"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { validationError, type ActionResult } from "@/lib/action-result";
import { dhakaToday } from "@/lib/expenses";
import { formatBDT } from "@/lib/format";
import { raiseAlert } from "@/lib/alerts";
import { courierLabel, generateSettlementNumber } from "@/lib/couriers";
import { settlementSchema } from "@/validations/courier";

// কুরিয়ার কম টাকা দিলে কত পর্যন্ত মেনে নেওয়া (খুচরা গোলমাল)
const SHORT_TOLERANCE = 10;

export async function createSettlement(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("couriers:manage");
  const p = settlementSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  const d = p.data;
  if (d.date > dhakaToday())
    return {
      ok: false,
      error: "লাল ঘর ঠিক করুন",
      fieldErrors: { date: ["আগামী দিনের তারিখ দেওয়া যায় না"] },
    };
  const ids = [...new Set(d.orderIds)];
  const orders = await prisma.order.findMany({
    where: {
      id: { in: ids },
      courierName: d.courier,
      status: "DELIVERED",
      settledAt: null,
    },
    select: { id: true, total: true, advancePaid: true, paymentMethod: true },
  });
  if (orders.length !== ids.length)
    return {
      ok: false,
      error: "কিছু অর্ডারের টাকা এর মধ্যে বুঝে নেওয়া হয়েছে বা অবস্থা বদলেছে — পাতা আবার খুলুন",
    };
  const expected =
    Math.round(
      orders.reduce(
        (s, o) =>
          s +
          (o.paymentMethod === "COD" ? Math.max(0, Number(o.total) - Number(o.advancePaid)) : 0),
        0,
      ) * 100,
    ) / 100;
  const fees = d.deliveryFee + d.codFee + d.returnFee;
  if (d.received + fees > expected + 0.01 && d.received > expected)
    return {
      ok: false,
      error: "লাল ঘর ঠিক করুন",
      fieldErrors: {
        received: [`বাছাই করা অর্ডারের মোট ${formatBDT(expected)} — পাওয়া টাকা এর বেশি হতে পারে না`],
      },
    };

  const now = new Date();
  let id = "";
  try {
    id = await prisma.$transaction(async (tx) => {
      const s = await tx.courierSettlement.create({
        data: {
          number: generateSettlementNumber(now),
          courier: d.courier,
          date: new Date(`${d.date}T00:00:00Z`),
          reference: d.reference || null,
          expected: expected.toFixed(2),
          received: d.received.toFixed(2),
          deliveryFee: d.deliveryFee.toFixed(2),
          codFee: d.codFee.toFixed(2),
          returnFee: d.returnFee.toFixed(2),
          method: d.method ?? null,
          note: d.note || null,
          receipt: d.receipt || null,
          createdById: user.id,
        },
      });
      // একসাথে দুজন একই অর্ডার বুঝে নিলে একজন আটকাবে
      const r = await tx.order.updateMany({
        where: { id: { in: ids }, settledAt: null, status: "DELIVERED" },
        data: { settlementId: s.id, settledAt: now },
      });
      if (r.count !== ids.length) throw new Error("RACE");
      return s.id;
    });
  } catch (e) {
    if (e instanceof Error && e.message === "RACE")
      return { ok: false, error: "কিছু অর্ডারের টাকা এর মধ্যে বুঝে নেওয়া হয়েছে — পাতা আবার খুলুন" };
    throw e;
  }

  const short = Math.round((expected - fees - d.received) * 100) / 100;
  if (short > SHORT_TOLERANCE)
    await raiseAlert({
      kind: "SETTLEMENT_SHORT",
      title: `${courierLabel(d.courier)} ${formatBDT(short)} কম দিয়েছে`,
      body: `${ids.length}টি অর্ডারে পাওয়ার কথা ${formatBDT(expected - fees)} (চার্জ বাদে), এসেছে ${formatBDT(d.received)}`,
      href: `/admin/couriers/settlements/${id}`,
      refKey: `settle-short:${id}`,
    });
  refresh();
  return {
    ok: true,
    message:
      short > SHORT_TOLERANCE
        ? `সেভ হয়েছে — হিসাবের চেয়ে ${formatBDT(short)} কম এসেছে`
        : `${ids.length}টি অর্ডারের টাকা বুঝে নেওয়া হলো`,
    data: { id },
  };
}

/** ভুল হলে বাতিল — অর্ডারগুলো আবার "পাওনা" হয় */
export async function deleteSettlement(id: string): Promise<ActionResult> {
  await requirePermission("couriers:manage");
  if (!z.string().min(1).max(40).safeParse(id).success) return { ok: false, error: "ভুল তথ্য" };
  const s = await prisma.courierSettlement.findUnique({ where: { id }, select: { id: true } });
  if (!s) return { ok: false, error: "পাওয়া যায়নি" };
  await prisma.$transaction([
    prisma.order.updateMany({
      where: { settlementId: id },
      data: { settlementId: null, settledAt: null },
    }),
    prisma.courierSettlement.delete({ where: { id } }),
  ]);
  refresh();
  return { ok: true, message: "বাতিল হলো — অর্ডারগুলো আবার পাওনার তালিকায়" };
}
