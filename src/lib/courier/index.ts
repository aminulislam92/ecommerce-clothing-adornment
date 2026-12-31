import { isDemo } from "@/lib/demo";
import { prisma } from "@/lib/prisma";
import { getIntegrations, isPathaoReady, isSteadfastReady } from "@/lib/integrations";
import { transitionOrder } from "@/lib/order-transition";
import { NEXT_STATUS } from "@/lib/order-status";
import { pathaoBook, pathaoStatus } from "@/lib/courier/pathao";
import { steadfastBook, steadfastStatus } from "@/lib/courier/steadfast";
import {
  COURIER_LABEL,
  mapCourierStatus,
  type BookResult,
  type CourierId,
} from "@/lib/courier/types";

export const BOOKABLE = ["CONFIRMED", "PROCESSING"] as const;

/** অর্ডার কুরিয়ারে বুক — সফল হলে অর্ডার "কুরিয়ারে" ও কাস্টমারকে SMS */
export async function bookOrder(orderId: string, provider: CourierId, userId: string) {
  const integ = await getIntegrations();
  const demo = isDemo(); // ডেমোতে কুরিয়ারে আসল পার্সেল নয় — বানানো কনসাইনমেন্ট নম্বর
  if (!demo && provider === "steadfast" && !isSteadfastReady(integ))
    return { ok: false as const, error: "Steadfast-এর API Key ও Secret সেটিংসে বসানো নেই" };
  if (!demo && provider === "pathao" && !isPathaoReady(integ))
    return { ok: false as const, error: "পাঠাও-এর চাবি ও স্টোর ID সেটিংসে বসানো নেই" };

  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return { ok: false as const, error: "অর্ডার পাওয়া যায়নি" };
  if (order.courierConsignmentId)
    return { ok: false as const, error: `${order.orderNumber} আগেই কুরিয়ারে বুক হয়েছে` };
  if (!(BOOKABLE as readonly string[]).includes(order.status))
    return {
      ok: false as const,
      error: `${order.orderNumber}: শুধু কনফার্ম বা প্যাকিং অবস্থার অর্ডার বুক করা যায়`,
    };

  const addr = order.shippingAddress as {
    address?: string;
    area?: string;
    district?: string;
    districtEn?: string;
  };
  const cod =
    order.paymentStatus === "PAID"
      ? 0
      : Math.max(0, Number(order.total) - Number(order.advancePaid));
  const input = {
    invoice: order.orderNumber,
    name: order.customerName,
    phone: order.customerPhone,
    // কুরিয়ার ইংরেজি জেলার নাম ভালো বোঝে — দুটোই দেওয়া
    address: [addr.address, addr.area, addr.district, addr.districtEn].filter(Boolean).join(", "),
    cod,
    note: order.note,
    itemDescription: order.items
      .map((i) => `${i.productName}${i.variantInfo ? ` (${i.variantInfo})` : ""} x${i.quantity}`)
      .join(", "),
    itemQuantity: order.items.reduce((s, i) => s + i.quantity, 0),
  };
  const res: BookResult = demo
    ? {
        ok: true,
        consignmentId: `DEMO-${order.orderNumber}`,
        trackingCode: `DEMO${order.orderNumber.replace(/\D/g, "")}`,
        status: "pending",
      }
    : provider === "steadfast"
      ? await steadfastBook(integ.steadfast, input)
      : await pathaoBook(integ.pathao, input);
  if (!res.ok) {
    await prisma.orderActivity.create({
      data: {
        orderId: order.id,
        kind: "NOTE",
        message: `${COURIER_LABEL[provider]} বুকিং ব্যর্থ: ${res.error}`,
        userId,
      },
    });
    return { ok: false as const, error: `${order.orderNumber}: ${res.error}` };
  }

  await prisma.$transaction([
    prisma.order.update({
      where: { id: order.id },
      data: {
        courierName: provider,
        courierConsignmentId: res.consignmentId,
        courierTrackingId: res.trackingCode,
        courierStatus: res.status,
        courierUpdatedAt: new Date(),
      },
    }),
    prisma.courierEvent.create({
      data: {
        orderId: order.id,
        provider,
        status: res.status,
        message: `বুক হয়েছে — কনসাইনমেন্ট ${res.consignmentId}`,
      },
    }),
  ]);
  const t = await transitionOrder({
    orderId: order.id,
    next: "SHIPPED",
    userId,
    note: `${COURIER_LABEL[provider]} ${res.trackingCode ?? res.consignmentId}`,
  });
  return {
    ok: true as const,
    orderNumber: order.orderNumber,
    trackingCode: res.trackingCode,
    warning: t.ok ? null : t.error,
  };
}

/**
 * কুরিয়ারের নতুন অবস্থা প্রয়োগ — webhook বা হাতে রিফ্রেশ থেকে।
 * একই অবস্থা বারবার এলে নতুন কিছু করে না।
 */
export async function applyCourierUpdate(opts: {
  provider: CourierId;
  consignmentId?: string | null;
  invoice?: string | null;
  status: string;
  message?: string | null;
}) {
  const order = await prisma.order.findFirst({
    where: {
      courierName: opts.provider,
      OR: [
        ...(opts.consignmentId ? [{ courierConsignmentId: String(opts.consignmentId) }] : []),
        ...(opts.invoice ? [{ orderNumber: String(opts.invoice) }] : []),
      ],
    },
  });
  if (!order) return { ok: false as const, error: "অর্ডার মেলেনি" };
  const same = order.courierStatus === opts.status && !opts.message;
  if (!same) {
    await prisma.$transaction([
      prisma.order.update({
        where: { id: order.id },
        data: { courierStatus: opts.status, courierUpdatedAt: new Date() },
      }),
      prisma.courierEvent.create({
        data: {
          orderId: order.id,
          provider: opts.provider,
          status: opts.status,
          message: opts.message?.slice(0, 500) ?? null,
        },
      }),
    ]);
  }
  const next = mapCourierStatus(opts.provider, opts.status);
  if (next && next !== order.status && NEXT_STATUS[order.status].includes(next)) {
    await transitionOrder({
      orderId: order.id,
      next,
      userId: null,
      note: `${COURIER_LABEL[opts.provider]}: ${opts.status}`,
      silent: true,
    });
  }
  return { ok: true as const, orderId: order.id };
}

/** হাতে "কুরিয়ার থেকে আপডেট" */
export async function syncCourierStatus(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order?.courierName || !order.courierConsignmentId)
    return { ok: false as const, error: "এই অর্ডার কুরিয়ারে বুক হয়নি" };
  if (order.courierConsignmentId.startsWith("DEMO-"))
    return { ok: false as const, error: "ডেমো বুকিং — অবস্থা হাতে বদলান" };
  const integ = await getIntegrations();
  const provider = order.courierName as CourierId;
  const res =
    provider === "steadfast"
      ? await steadfastStatus(integ.steadfast, order.courierConsignmentId)
      : await pathaoStatus(integ.pathao, order.courierConsignmentId);
  if (!res.ok) return res;
  await applyCourierUpdate({
    provider,
    consignmentId: order.courierConsignmentId,
    status: res.status,
  });
  return { ok: true as const, status: res.status };
}
