"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { validationError, type ActionResult } from "@/lib/action-result";
import { couponSchema, type CouponInput } from "@/validations/settings";

async function allowed() {
  const user = await getCurrentUser();
  return !!user && can(user.role, "coupons:manage");
}
const idSchema = z.string().min(1).max(40);

// তারিখ ঘরে শুধু দিন — শুরু সেই দিনের ভোর ১২টা, শেষ রাত ১১:৫৯ (বাংলাদেশ সময়)
function endOfDayDhaka(date: string) {
  return new Date(`${date.slice(0, 10)}T23:59:59+06:00`);
}
function startOfDayDhaka(date: string) {
  return new Date(`${date.slice(0, 10)}T00:00:00+06:00`);
}

export async function saveCoupon(id: string | null, input: CouponInput): Promise<ActionResult> {
  if (!(await allowed())) return { ok: false, error: "অনুমতি নেই" };
  if (id !== null && !idSchema.safeParse(id).success) return { ok: false, error: "ভুল অনুরোধ" };
  const parsed = couponSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const d = parsed.data;
  const data = {
    code: d.code,
    type: d.type,
    minOrder: d.minOrder,
    maxUses: d.maxUses ?? null,
    expiresAt: d.expiresAt ? endOfDayDhaka(d.expiresAt) : null,
    startsAt: d.startsAt ? startOfDayDhaka(d.startsAt) : null,
    isActive: d.isActive,
    maxDiscount: d.type === "PERCENT" ? (d.maxDiscount ?? null) : null,
    perCustomer: d.perCustomer ?? null,
    firstOrderOnly: d.firstOrderOnly,
    scope: d.scope,
    categoryIds: d.scope === "ALL" ? [] : d.categoryIds,
    productIds: d.scope === "ALL" ? [] : d.productIds,
    allowSaleItems: d.allowSaleItems,
    isPublic: d.isPublic,
    note: d.note || null,
    value: d.type === "FREE_DELIVERY" ? 0 : d.value,
  };
  const clash = await prisma.coupon.findFirst({
    where: { code: d.code, NOT: id ? { id } : undefined },
  });
  if (clash)
    return {
      ok: false,
      error: "এই কোড আগে থেকেই আছে",
      fieldErrors: { code: ["এই কোড আগে থেকেই আছে"] },
    };
  if (id) await prisma.coupon.update({ where: { id }, data });
  else await prisma.coupon.create({ data });
  refresh();
  return { ok: true, message: id ? "কুপন আপডেট হয়েছে" : "কুপন তৈরি হয়েছে" };
}

export async function setCouponActive(id: string, isActive: boolean): Promise<ActionResult> {
  if (!(await allowed()) || !idSchema.safeParse(id).success)
    return { ok: false, error: "অনুমতি নেই" };
  await prisma.coupon.update({ where: { id }, data: { isActive } });
  refresh();
  return { ok: true, message: isActive ? "কুপন চালু" : "কুপন বন্ধ" };
}

/** ব্যবহার হয়নি এমন কুপন মুছে যায়; অর্ডারে ব্যবহার হলে শুধু বন্ধ হয় (অর্ডারের হিসাব ঠিক রাখতে) */
export async function deleteCoupon(id: string): Promise<ActionResult> {
  if (!(await allowed()) || !idSchema.safeParse(id).success)
    return { ok: false, error: "অনুমতি নেই" };
  const used = await prisma.order.count({ where: { couponId: id } });
  if (used > 0) {
    await prisma.coupon.update({ where: { id }, data: { isActive: false } });
    refresh();
    return { ok: true, message: "অর্ডারে ব্যবহার হয়েছে, তাই মোছা হয়নি — বন্ধ করা হলো" };
  }
  await prisma.coupon.delete({ where: { id } });
  refresh();
  return { ok: true, message: "কুপন মুছে ফেলা হয়েছে" };
}
