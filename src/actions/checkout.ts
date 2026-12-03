"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSite } from "@/lib/catalog";
import { getCartLines, LAST_ORDER_COOKIE, readCartSessionId } from "@/lib/cart";
import { getCurrentUser } from "@/lib/dal";
import { generateOrderNumber } from "@/lib/format";
import { rateLimit } from "@/lib/rate-limit";
import { computeTotals, deliveryChargeFor, evaluateCoupon } from "@/lib/pricing";
import { notifyOwnerNewOrder } from "@/lib/notify";
import { validationError, type ActionResult } from "@/lib/action-result";
import { checkoutSchema, type CheckoutInput } from "@/validations/checkout";
import { DIVISIONS, findDistrict, zoneFor } from "@/data/bd-districts";

async function findCoupon(code: string) {
  const c = await prisma.coupon.findUnique({ where: { code: code.trim().toUpperCase() } });
  if (!c) return null;
  return {
    id: c.id,
    type: c.type,
    value: Number(c.value),
    minOrder: Number(c.minOrder),
    maxUses: c.maxUses,
    usedCount: c.usedCount,
    expiresAt: c.expiresAt,
    isActive: c.isActive,
  };
}

/** চেকআউটে "প্রয়োগ করুন" — সাবটোটাল সার্ভারে কার্ট থেকেই হিসাব হয় */
export async function previewCoupon(
  code: string,
): Promise<{ ok: true; code: string; discount: number } | { ok: false; error: string }> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`coupon:${ip}`, 20, 10 * 60 * 1000).ok)
    return { ok: false, error: "অনেকবার চেষ্টা হয়েছে — কিছুক্ষণ পরে আবার দিন" };
  if (!code.trim()) return { ok: false, error: "কুপন কোড লিখুন" };
  const lines = await getCartLines();
  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  const coupon = await findCoupon(code);
  const res = evaluateCoupon(coupon, subtotal, new Date());
  return res.ok ? { ok: true, code: code.trim().toUpperCase(), discount: res.discount } : res;
}

class CheckoutError extends Error {}

export async function placeOrder(input: CheckoutInput): Promise<ActionResult> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`order:${ip}`, 10, 15 * 60 * 1000).ok)
    return { ok: false, error: "অল্প সময়ে অনেক অর্ডার — কিছুক্ষণ পরে চেষ্টা করুন বা ফোন করুন" };

  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const data = parsed.data;

  const sid = await readCartSessionId();
  const lines = await getCartLines(sid);
  if (!sid || lines.length === 0) return { ok: false, error: "আপনার কার্ট খালি" };
  const unavailable = lines.filter((l) => !l.available);
  if (unavailable.length)
    return {
      ok: false,
      error: `স্টক বদলেছে: ${unavailable.map((l) => l.title).join(", ")} — কার্ট দেখে আবার চেষ্টা করুন`,
    };

  const site = await getSite();
  const district = findDistrict(data.district)!;
  const zone = zoneFor(district.name, data.dhakaArea);
  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);

  let couponId: string | null = null;
  let discount = 0;
  if (data.couponCode) {
    const coupon = await findCoupon(data.couponCode);
    const res = evaluateCoupon(coupon, subtotal, new Date());
    if (!res.ok) return { ok: false, error: res.error, fieldErrors: { couponCode: [res.error] } };
    couponId = coupon!.id;
    discount = res.discount;
  }
  const totals = computeTotals(subtotal, deliveryChargeFor(zone, site), discount);
  const user = await getCurrentUser();

  let orderNumber = "";
  try {
    orderNumber = await prisma.$transaction(async (tx) => {
      // স্টক কমানো — একই সময়ে দুজন শেষ পিসটা কিনতে চাইলে একজনই পাবে
      for (const l of lines) {
        const res = await tx.productVariant.updateMany({
          where: { id: l.variantId, stock: { gte: l.quantity } },
          data: { stock: { decrement: l.quantity } },
        });
        if (res.count === 0) throw new CheckoutError(`"${l.title}" এর স্টক শেষ হয়ে গেছে`);
        await tx.product.update({
          where: { id: l.productId },
          data: { totalStock: { decrement: l.quantity } },
        });
      }
      if (couponId) {
        const used = await tx.coupon.updateMany({
          where: {
            id: couponId,
            OR: [{ maxUses: null }, { usedCount: { lt: tx.coupon.fields.maxUses } }],
          },
          data: { usedCount: { increment: 1 } },
        });
        if (used.count === 0) throw new CheckoutError("কুপনটি আর ব্যবহার করা যাবে না");
      }

      let number = generateOrderNumber();
      for (let i = 0; i < 5 && (await tx.order.findUnique({ where: { orderNumber: number } })); i++)
        number = generateOrderNumber();

      await tx.order.create({
        data: {
          orderNumber: number,
          userId: user?.id ?? null,
          source: "WEBSITE",
          paymentMethod: "COD",
          deliveryZone: zone,
          customerName: data.name,
          customerPhone: data.phone,
          shippingAddress: {
            division: DIVISIONS[district.division],
            district: district.nameBn,
            districtEn: district.name,
            area: data.area,
            address: data.address,
          },
          note: data.note || null,
          subtotal: totals.subtotal,
          deliveryCharge: totals.delivery,
          discount: totals.discount,
          total: totals.total,
          couponId,
          items: {
            create: lines.map((l) => ({
              variantId: l.variantId,
              productName: l.title,
              variantInfo: l.variantInfo,
              unitPrice: l.price,
              quantity: l.quantity,
            })),
          },
        },
      });
      await tx.cartItem.deleteMany({ where: { cart: { sessionId: sid } } });
      return number;
    });
  } catch (e) {
    if (e instanceof CheckoutError) return { ok: false, error: e.message };
    console.error("[order] placeOrder failed", e);
    return { ok: false, error: "অর্ডার সেভ করা যায়নি — আবার চেষ্টা করুন বা ফোন করুন" };
  }

  updateTag("catalog"); // স্টক বদলেছে
  (await cookies()).set(LAST_ORDER_COOKIE, orderNumber, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
  await notifyOwnerNewOrder({
    orderNumber,
    customerName: data.name,
    customerPhone: data.phone,
    total: totals.total,
    itemCount: lines.reduce((s, l) => s + l.quantity, 0),
  });
  redirect(`/order/success/${orderNumber}`);
}
