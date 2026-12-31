import { randomBytes } from "node:crypto";
import { notifyOrder } from "@/lib/customer-notify";
import { raiseAlert } from "@/lib/alerts";
import { headers } from "next/headers";
import { after } from "next/server";
import { sendOrderEvent } from "@/lib/order-events";
import { prisma } from "@/lib/prisma";
import { formatBDT } from "@/lib/format";
import { getIntegrations, isSslczReady } from "@/lib/integrations";
import { notifyCustomerConfirmed, notifyOwnerNewOrder } from "@/lib/notify";
import { transitionOrder } from "@/lib/order-transition";
import { createSession, validatePayment, type Validation } from "@/lib/payment/sslcommerz";

// অনলাইন পেমেন্টের পুরো ধারা — চেকআউট, আবার চেষ্টা, success/IPN, ব্যর্থ, মেয়াদ শেষ।
// success আর IPN দুটোই confirmPayment ডাকে; যেটা আগে আসে সেটাই কাজ করে, পরেরটা কিছু করে না।

/** কাস্টমার এতক্ষণ পেমেন্ট না করলে অর্ডার বাতিল, স্টক ফেরত */
export const PAYMENT_TIMEOUT_MIN = 45;

export async function siteOrigin() {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");
  if (env) return env;
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

export const newTranId = (orderNumber: string) =>
  `PAY-${orderNumber}-${randomBytes(3).toString("hex").toUpperCase()}`;

/** অর্ডারের বাকি টাকার জন্য নতুন পেমেন্ট সেশন — প্রতিবার নতুন tranId */
export async function startOnlinePayment(
  orderId: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const i = await getIntegrations();
  if (!isSslczReady(i)) return { ok: false, error: "অনলাইন পেমেন্ট এখন চালু নেই" };
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: { select: { productName: true, quantity: true } } },
  });
  if (!order) return { ok: false, error: "অর্ডার পাওয়া যায়নি" };
  const due = Math.round((Number(order.total) - Number(order.advancePaid)) * 100) / 100;
  if (due <= 0) return { ok: false, error: "এই অর্ডারের টাকা আগেই পরিশোধ হয়েছে" };

  const tranId = newTranId(order.orderNumber);
  await prisma.payment.create({
    data: { orderId, gateway: "SSLCOMMERZ", tranId, amount: due, status: "UNPAID" },
  });
  const origin = await siteOrigin();
  const addr = order.shippingAddress as { address?: string; area?: string; districtEn?: string };
  const res = await createSession(i.sslcommerz, {
    tranId,
    amount: due,
    successUrl: `${origin}/api/payment/sslcommerz/success`,
    failUrl: `${origin}/api/payment/sslcommerz/fail`,
    cancelUrl: `${origin}/api/payment/sslcommerz/cancel`,
    ipnUrl: `${origin}/api/payment/sslcommerz/ipn`,
    customer: {
      name: order.customerName,
      phone: order.customerPhone,
      address: [addr.address, addr.area].filter(Boolean).join(", "),
      city: addr.districtEn || "Dhaka",
    },
    productName: order.items.map((it) => it.productName).join(", "),
    itemCount: order.items.reduce((s, it) => s + it.quantity, 0),
    orderId,
  });
  if (!res.ok) {
    await prisma.payment.update({
      where: { tranId },
      data: { status: "FAILED", rawResponse: { error: res.error } },
    });
    console.error(`[payment] session ব্যর্থ ${order.orderNumber}: ${res.error}`);
  }
  return res;
}

export type ConfirmResult =
  { ok: true; orderNumber: string } | { ok: false; error: string; orderNumber?: string };

const statusOk = (v: Validation) => v.status === "VALID" || v.status === "VALIDATED";

/** success বা IPN থেকে — SSLCommerz-এর Validation API দিয়ে যাচাই করে তবেই পরিশোধিত */
export async function confirmPayment(tranId: string, valId: string): Promise<ConfirmResult> {
  const payment = await prisma.payment.findUnique({
    where: { tranId },
    include: { order: { select: { orderNumber: true } } },
  });
  if (!payment || payment.gateway !== "SSLCOMMERZ")
    return { ok: false, error: "পেমেন্ট পাওয়া যায়নি" };
  const orderNumber = payment.order.orderNumber;
  if (payment.status === "PAID") return { ok: true, orderNumber };
  if (!valId) return { ok: false, error: "val_id নেই", orderNumber };

  const i = await getIntegrations();
  const v = await validatePayment(i.sslcommerz, valId);
  const amount = Number(v?.currency_amount ?? v?.amount);
  const problem = !v
    ? "SSLCommerz থেকে যাচাইয়ের উত্তর আসেনি"
    : !statusOk(v)
      ? `যাচাই ব্যর্থ (${v.status})`
      : v.tran_id !== tranId
        ? "ট্রানজেকশন আইডি মেলেনি"
        : (v.currency_type ?? "BDT") !== "BDT"
          ? "মুদ্রা মেলেনি"
          : !(Math.abs(amount - Number(payment.amount)) < 0.01)
            ? "টাকার পরিমাণ মেলেনি"
            : null;
  if (problem) {
    // যাচাই না হওয়া পর্যন্ত UNPAID থাকে — IPN পরে এলে আবার চেষ্টা হবে; জাল হলে লগে থাকে
    await prisma.payment.updateMany({
      where: { id: payment.id, status: "UNPAID" },
      data: { rawResponse: (v ?? { error: problem }) as object },
    });
    console.error(`[payment] ${tranId}: ${problem}`);
    return { ok: false, error: problem, orderNumber };
  }

  const risky = String(v!.risk_level ?? "0") === "1";
  const outcome = await prisma.$transaction(async (tx) => {
    // শর্তসহ — success ও IPN একসাথে এলেও একবারই
    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: { in: ["UNPAID", "FAILED"] } },
      data: { status: "PAID", valId, rawResponse: v as object },
    });
    if (claimed.count === 0) return null;
    const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId } });
    const paid = Math.min(Number(order.total), Number(order.advancePaid) + Number(payment.amount));
    const fullyPaid = paid >= Number(order.total) - 0.001;
    const next =
      order.status === "PENDING" ? (risky ? ("ON_HOLD" as const) : ("CONFIRMED" as const)) : null;
    await tx.order.update({
      where: { id: order.id },
      data: {
        advancePaid: paid,
        ...(fullyPaid ? { paymentStatus: "PAID" as const } : {}),
        ...(next ? { status: next } : {}),
      },
    });
    const parts = [
      `অনলাইনে পেমেন্ট এসেছে: ${formatBDT(payment.amount)}`,
      v!.card_type ? `(${v!.card_type})` : "",
      v!.bank_tran_id ? `ব্যাংক TrxID ${v!.bank_tran_id}` : "",
    ];
    await tx.orderActivity.create({
      data: { orderId: order.id, kind: "NOTE", message: parts.filter(Boolean).join(" ") },
    });
    if (next)
      await tx.orderActivity.create({
        data: {
          orderId: order.id,
          kind: "STATUS_CHANGED",
          message: risky
            ? "নতুন → হোল্ড — SSLCommerz পেমেন্টটিকে ঝুঁকিপূর্ণ বলেছে, পাঠানোর আগে কাস্টমারকে ফোন করে যাচাই করুন"
            : "নতুন → কনফার্ম (অনলাইনে টাকা পাওয়া গেছে)",
        },
      });
    if (order.status === "CANCELLED")
      await tx.orderActivity.create({
        data: {
          orderId: order.id,
          kind: "NOTE",
          message:
            "⚠️ অর্ডারটি সময়মতো পেমেন্ট না হওয়ায় বাতিল হয়েছিল, পরে টাকা এসেছে — কাস্টমারকে ফোন করে নতুন অর্ডার তুলুন বা SSLCommerz প্যানেল থেকে রিফান্ড দিন",
        },
      });
    return { order, next, paid };
  });
  if (!outcome) return { ok: true, orderNumber }; // অন্য কলব্যাক আগেই করেছে

  const { order, next, paid } = outcome;
  await notifyOrder(payment.orderId, "PAID", { amount: Number(payment.amount) }).catch(() => 0);
  await raiseAlert({
    kind: "ONLINE_PAYMENT",
    title: `অনলাইনে ${formatBDT(payment.amount)} এসেছে — ${orderNumber}`,
    body: `${order.customerName}${risky ? " — ঝুঁকিপূর্ণ বলে হোল্ডে, যাচাই করুন" : ""}`,
    href: `/admin/orders/${order.id}`,
    refKey: `pay:${payment.id}`,
  });
  // বিজ্ঞাপন প্ল্যাটফর্মে Purchase (অনলাইনে টাকা পাওয়া গেছে)
  try {
    after(() => sendOrderEvent(order.id, "paid"));
  } catch {
    void sendOrderEvent(order.id, "paid");
  }
  if (next) {
    const items = await prisma.orderItem.aggregate({
      where: { orderId: order.id },
      _sum: { quantity: true },
    });
    await notifyOwnerNewOrder({
      id: order.id,
      orderNumber,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      total: Number(order.total),
      itemCount: items._sum.quantity ?? 0,
    });
    if (next === "CONFIRMED")
      await notifyCustomerConfirmed({
        id: order.id,
        orderNumber,
        customerPhone: order.customerPhone,
        total: Number(order.total),
        due: Math.max(0, Number(order.total) - paid),
      });
  }
  return { ok: true, orderNumber };
}

/** fail/cancel — পেমেন্ট ব্যর্থ, অর্ডার থাকে (আবার চেষ্টা বা ক্যাশ অন ডেলিভারি) */
export async function failPayment(
  tranId: string,
  raw: Record<string, unknown>,
  cancelled: boolean,
) {
  const payment = await prisma.payment.findUnique({
    where: { tranId },
    include: { order: { select: { orderNumber: true } } },
  });
  if (!payment) return null;
  const changed = await prisma.payment.updateMany({
    where: { id: payment.id, status: "UNPAID" },
    data: { status: "FAILED", rawResponse: raw as object },
  });
  if (changed.count) {
    await prisma.orderActivity.create({
      data: {
        orderId: payment.orderId,
        kind: "NOTE",
        message: cancelled ? "কাস্টমার অনলাইন পেমেন্ট বাতিল করেছেন" : "অনলাইন পেমেন্ট ব্যর্থ হয়েছে",
      },
    });
    // নিজে বাতিল করলে জানানোর দরকার নেই
    if (!cancelled) await notifyOrder(payment.orderId, "PAYMENT_FAILED").catch(() => 0);
  }
  return payment.order.orderNumber;
}

/**
 * পেমেন্ট না করে চলে গেলে স্টক আটকে থাকে — সময় পেরোলে অর্ডার বাতিল, স্টক ফেরত।
 * আলাদা ক্রন লাগে না: নতুন অর্ডার ও অ্যাডমিনের অর্ডার পেজ খুললেই চলে।
 */
export async function expireUnpaidOnline() {
  const cutoff = new Date(Date.now() - PAYMENT_TIMEOUT_MIN * 60 * 1000);
  const stale = await prisma.order.findMany({
    where: {
      paymentMethod: "SSLCOMMERZ",
      paymentStatus: "UNPAID",
      status: "PENDING",
      advancePaid: 0,
      createdAt: { lt: cutoff },
      payments: { none: { OR: [{ status: "PAID" }, { createdAt: { gte: cutoff } }] } },
    },
    select: { id: true },
    take: 50,
  });
  for (const o of stale)
    await transitionOrder({
      orderId: o.id,
      next: "CANCELLED",
      userId: null,
      note: `${PAYMENT_TIMEOUT_MIN} মিনিটে অনলাইন পেমেন্ট হয়নি — নিজে বাতিল`,
      silent: true,
    }).catch(() => {});
  return stale.length;
}
