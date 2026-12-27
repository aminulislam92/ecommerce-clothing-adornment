"use server";

import { after } from "next/server";

import type { z } from "zod";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSite } from "@/lib/catalog";
import { getCartLines, LAST_ORDER_COOKIE, readCartSessionId } from "@/lib/cart";
import { getCurrentUser } from "@/lib/dal";
import { BD_PHONE_REGEX, generateOrderNumber } from "@/lib/format";
import { rateLimit } from "@/lib/rate-limit";
import { computeTotals, deliveryChargeFor, evaluateCoupon } from "@/lib/pricing";
import { notifyOwnerNewOrder } from "@/lib/notify";
import { isPhoneBlocked } from "@/lib/customers";
import { linkOrderStock, StockError, takeStock, uniqueOrderNumber } from "@/lib/order-stock";
import { validationError, type ActionResult } from "@/lib/action-result";
import { checkoutSchema, normalizePhone, type CheckoutInput } from "@/validations/checkout";
import { DIVISIONS, findDistrict, zoneFor } from "@/data/bd-districts";
import { getIntegrations, isOnlinePaymentOn } from "@/lib/integrations";
import { MAX_ADDRESSES } from "@/lib/addresses";
import { readAttribution } from "@/lib/attribution";
import { sendOrderEvent } from "@/lib/order-events";
import { checkStockAlerts } from "@/lib/alerts";
import { expireUnpaidOnline, startOnlinePayment } from "@/lib/payment/online";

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

  if (await isPhoneBlocked(data.phone))
    return {
      ok: false,
      error: "এই নম্বর থেকে অনলাইনে অর্ডার নেওয়া যাচ্ছে না — অর্ডার করতে দোকানে সরাসরি ফোন করুন",
    };

  const sid = await readCartSessionId();
  const lines = await getCartLines(sid);
  if (!sid || lines.length === 0) return { ok: false, error: "আপনার কার্ট খালি" };
  const unavailable = lines.filter((l) => !l.available);
  if (unavailable.length)
    return {
      ok: false,
      error: `স্টক বদলেছে: ${unavailable.map((l) => l.title).join(", ")} — কার্ট দেখে আবার চেষ্টা করুন`,
    };

  const online = data.paymentMethod === "SSLCOMMERZ";
  if (online && !isOnlinePaymentOn(await getIntegrations()))
    return { ok: false, error: "অনলাইন পেমেন্ট এখন বন্ধ — ক্যাশ অন ডেলিভারি বাছাই করুন" };
  // পেমেন্ট না করে চলে যাওয়া পুরনো অর্ডারের স্টক ছেড়ে দেওয়া
  await expireUnpaidOnline().catch(() => {});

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
  // কোন বিজ্ঞাপন/লিংক থেকে এসেছেন — রিপোর্ট আর সার্ভার ইভেন্টের জন্য
  const attr = await readAttribution();
  const referer = (await headers()).get("referer");

  let orderNumber = "";
  let orderId = "";
  try {
    ({ orderNumber, orderId } = await prisma.$transaction(async (tx) => {
      const moved = await takeStock(
        tx,
        lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity, title: l.title })),
        { reason: "SALE", userId: user?.id ?? null },
      );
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

      const number = await uniqueOrderNumber(tx, generateOrderNumber);

      const created = await tx.order.create({
        data: {
          orderNumber: number,
          userId: user?.id ?? null,
          source: "WEBSITE",
          utmSource: attr.utmSource,
          utmMedium: attr.utmMedium,
          utmCampaign: attr.utmCampaign,
          tracking: { ...attr.tracking, url: referer?.slice(0, 300) ?? null },
          paymentMethod: online ? "SSLCOMMERZ" : "COD",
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
          activity: {
            create: {
              kind: "CREATED",
              message: online
                ? "ওয়েবসাইট থেকে অর্ডার — অনলাইন পেমেন্টের অপেক্ষায়"
                : "ওয়েবসাইট থেকে অর্ডার",
            },
          },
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
      // অর্ডার হয়ে গেছে — অসম্পূর্ণ তালিকায় "উদ্ধার হয়েছে" (একই কার্ট বা একই নম্বর)
      await tx.incompleteCheckout.updateMany({
        where: {
          OR: [{ sessionId: sid }, { phone: data.phone }],
          status: { not: "CONVERTED" },
        },
        data: { status: "CONVERTED", convertedOrderId: created.id },
      });
      await linkOrderStock(tx, moved, created.id);
      return { orderNumber: number, orderId: created.id };
    }));
  } catch (e) {
    if (e instanceof CheckoutError || e instanceof StockError)
      return { ok: false, error: e.message };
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
  if (user && data.saveAddress) await rememberAddress(user.id, data).catch(() => {});
  // বিজ্ঞাপন প্ল্যাটফর্মে Purchase/Lead — উত্তর পাঠানোর পরে, কাস্টমারকে অপেক্ষা করতে হয় না
  after(() => sendOrderEvent(orderId, "placed"));
  // স্টক কম/শেষ হলে অ্যাডমিনকে জানানো
  after(() => checkStockAlerts(lines.map((l) => l.variantId)));

  if (online) {
    // মালিককে খবর যায় টাকা আসার পর (confirmPayment) — না দিলে অর্ডার নিজে বাতিল হয়
    const pay = await startOnlinePayment(orderId);
    redirect(pay.ok ? pay.url : `/order/pay/${orderNumber}?status=error`);
  }
  await notifyOwnerNewOrder({
    id: orderId,
    orderNumber,
    customerName: data.name,
    customerPhone: data.phone,
    total: totals.total,
    itemCount: lines.reduce((s, l) => s + l.quantity, 0),
  });
  redirect(`/order/success/${orderNumber}`);
}

/**
 * চেকআউটে সঠিক ফোন নম্বর লিখলেই খসড়া রাখা — অর্ডার শেষ না করলে মালিক ফোন করে সাহায্য করতে পারেন।
 * ফর্মের নিচে কাস্টমারকে জানানো থাকে।
 */
export async function saveCheckoutDraft(input: {
  phone: string;
  name?: string;
  district?: string;
  area?: string;
  address?: string;
}): Promise<void> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`draft:${ip}`, 30, 10 * 60 * 1000).ok) return;
  const phone = normalizePhone(String(input.phone ?? ""));
  if (!BD_PHONE_REGEX.test(phone)) return;
  const sid = await readCartSessionId();
  if (!sid) return;
  const lines = await getCartLines(sid);
  if (lines.length === 0) return;
  const cut = (v: unknown, n: number) =>
    typeof v === "string" ? v.trim().slice(0, n) || null : null;
  const district =
    typeof input.district === "string" && findDistrict(input.district) ? input.district : null;
  const data = {
    phone,
    name: cut(input.name, 80),
    district,
    area: cut(input.area, 80),
    address: cut(input.address, 300),
    items: lines.map((l) => ({
      variantId: l.variantId,
      title: l.title,
      variantInfo: l.variantInfo,
      quantity: l.quantity,
      price: l.price,
    })),
    subtotal: lines.reduce((s, l) => s + l.price * l.quantity, 0),
  };
  const user = await getCurrentUser();
  const prev = await prisma.incompleteCheckout.findUnique({
    where: { sessionId: sid },
    select: { status: true },
  });
  // আগের খসড়া অর্ডার হয়ে গেছে বা "আগ্রহী নন" ছিল — এটা নতুন চেষ্টা
  const fresh =
    prev && (prev.status === "CONVERTED" || prev.status === "NOT_INTERESTED")
      ? {
          status: "NEW",
          note: null,
          handledById: null,
          handledAt: null,
          convertedOrderId: null,
          smsSentAt: null,
          restoreToken: null,
        }
      : {};
  await prisma.incompleteCheckout.upsert({
    where: { sessionId: sid },
    create: { sessionId: sid, userId: user?.id ?? null, ...data },
    update: { ...data, ...fresh, ...(user ? { userId: user.id } : {}) },
  });
}

/** চেকআউটের নতুন ঠিকানা ঠিকানা বইয়ে — একই ঠিকানা দুবার নয়, সর্বোচ্চ সীমা মেনে */
async function rememberAddress(userId: string, d: z.output<typeof checkoutSchema>) {
  const same = await prisma.address.findFirst({
    where: { userId, district: d.district, upazila: d.area, fullAddress: d.address },
    select: { id: true },
  });
  if (same) return;
  const count = await prisma.address.count({ where: { userId } });
  if (count >= MAX_ADDRESSES) return;
  await prisma.address.create({
    data: {
      userId,
      name: d.name,
      phone: d.phone,
      division: findDistrict(d.district)!.division,
      district: d.district,
      dhakaArea: d.district === "Dhaka" ? (d.dhakaArea ?? null) : null,
      upazila: d.area,
      fullAddress: d.address,
      isDefault: count === 0,
    },
  });
}
