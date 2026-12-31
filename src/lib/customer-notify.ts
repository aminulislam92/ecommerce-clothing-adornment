import { after } from "next/server";
import { Prisma, type CustomerNotifKind } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { sendPush } from "@/lib/push";
import { formatBDT as formatTaka } from "@/lib/format";
import { getSite } from "@/lib/catalog";

// কাস্টমারের বেলের নোটিফিকেশন — অর্ডার, পেমেন্ট, পছন্দের পণ্য, নিরাপত্তা, মালিকের অফার।
// সাথে ফোনে পুশ (কাস্টমার চালু করে থাকলে)।

export const CN_KIND_LABEL: Record<CustomerNotifKind, string> = {
  ORDER_STATUS: "অর্ডারের খবর",
  PAYMENT: "পেমেন্ট",
  PRICE_DROP: "দাম কমেছে",
  BACK_IN_STOCK: "আবার স্টকে",
  SECURITY: "অ্যাকাউন্টের নিরাপত্তা",
  OFFER: "অফার ও খবর",
};

/** মালিক যেগুলো বন্ধ করতে পারেন (নিরাপত্তা সবসময় চালু, অফার মালিক নিজে পাঠান) */
export const AUTO_KINDS = ["ORDER_STATUS", "PAYMENT", "PRICE_DROP", "BACK_IN_STOCK"] as const;
export type AutoKind = (typeof AUTO_KINDS)[number];
export type CustomerNotifySettings = Record<AutoKind, boolean>;

export async function getCustomerNotifySettings(): Promise<CustomerNotifySettings> {
  const row = await prisma.setting.findUnique({ where: { key: "customerNotify" } });
  const v = (row?.value ?? {}) as Partial<CustomerNotifySettings>;
  const out = {} as CustomerNotifySettings;
  for (const k of AUTO_KINDS) out[k] = typeof v[k] === "boolean" ? v[k] : true;
  return out;
}

export async function saveCustomerNotifySettings(s: CustomerNotifySettings) {
  await prisma.setting.upsert({
    where: { key: "customerNotify" },
    create: { key: "customerNotify", value: s },
    update: { value: s },
  });
}

type Notif = {
  kind: CustomerNotifKind;
  title: string;
  body: string;
  href?: string | null;
  refKey: string;
  broadcastId?: string;
};

/** রিকোয়েস্ট শেষে পুশ — না হলে সাথে সাথে (ক্রন/স্ক্রিপ্ট) */
function later(fn: () => Promise<unknown>) {
  try {
    after(() => fn().catch(() => {}));
  } catch {
    void fn().catch(() => {});
  }
}

/** কয়েকজনকে একই নোটিফিকেশন; আগে পাঠানো (একই refKey) হলে বাদ। কতজন নতুন পেল */
export async function notifyUsers(userIds: string[], n: Notif) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return 0;
  if (n.kind !== "SECURITY" && n.kind !== "OFFER") {
    const s = await getCustomerNotifySettings();
    if (!s[n.kind as AutoKind]) return 0;
  }
  // যাদের কাছে আগে যায়নি — পুশও শুধু তাদের
  const already = await prisma.customerNotification.findMany({
    where: { userId: { in: ids }, refKey: n.refKey },
    select: { userId: true },
  });
  const skip = new Set(already.map((a) => a.userId));
  const fresh = ids.filter((id) => !skip.has(id));
  if (!fresh.length) return 0;
  const r = await prisma.customerNotification.createMany({
    data: fresh.map((userId) => ({
      userId,
      kind: n.kind,
      title: n.title,
      body: n.body,
      href: n.href ?? null,
      refKey: n.refKey,
      broadcastId: n.broadcastId ?? null,
    })),
    skipDuplicates: true,
  });
  later(async () => {
    const site = await getSite();
    return sendPush(fresh, {
      title: n.title,
      body: n.body,
      href: n.href,
      tag: n.refKey.slice(0, 60),
      icon: site.favicon ?? site.logo,
    });
  });
  return r.count;
}

/** অর্ডারটা কোন কোন কাস্টমারের — নিজের অ্যাকাউন্টে করা, বা একই নম্বরের কাস্টমার অ্যাকাউন্ট */
async function orderOwners(order: { userId: string | null; customerPhone: string }) {
  const users = await prisma.user.findMany({
    where: {
      role: "CUSTOMER",
      isBlocked: false,
      anonymizedAt: null,
      OR: [...(order.userId ? [{ id: order.userId }] : []), { phone: order.customerPhone }],
    },
    select: { id: true },
  });
  return users.map((u) => u.id);
}

export type OrderEvent =
  | "CONFIRMED"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "RETURNED"
  | "PAID"
  | "PAYMENT_FAILED"
  | "REFUNDED";

/** অর্ডারের খবর কাস্টমারের বেলে */
export async function notifyOrder(orderId: string, event: OrderEvent, extra?: { amount?: number }) {
  const o = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      customerPhone: true,
      total: true,
      advancePaid: true,
      courierTrackingId: true,
    },
  });
  if (!o) return 0;
  const owners = await orderOwners(o);
  if (!owners.length) return 0;
  const due = Math.max(0, Number(o.total) - Number(o.advancePaid));
  const num = o.orderNumber;
  const msg: Record<OrderEvent, { title: string; body: string }> = {
    CONFIRMED: {
      title: `অর্ডার ${num} কনফার্ম হয়েছে`,
      body: "আমরা পণ্য প্যাক করছি, কুরিয়ারে দিলে জানাব।",
    },
    SHIPPED: {
      title: `অর্ডার ${num} কুরিয়ারে দেওয়া হয়েছে`,
      body: `${o.courierTrackingId ? `ট্র্যাকিং: ${o.courierTrackingId}। ` : ""}${due ? `ডেলিভারির সময় ${formatTaka(due)} দিতে হবে।` : "টাকা দেওয়া আছে।"}`,
    },
    DELIVERED: { title: `অর্ডার ${num} ডেলিভারি হয়েছে`, body: "আমাদের থেকে কেনার জন্য ধন্যবাদ!" },
    CANCELLED: {
      title: `অর্ডার ${num} বাতিল হয়েছে`,
      body: "কোনো প্রশ্ন থাকলে আমাদের সাথে যোগাযোগ করুন।",
    },
    RETURNED: { title: `অর্ডার ${num} ফেরত এসেছে`, body: "পার্সেলটি আমাদের কাছে ফিরে এসেছে।" },
    PAID: {
      title: `অর্ডার ${num}-এর পেমেন্ট পেয়েছি`,
      body: extra?.amount
        ? `${formatTaka(extra.amount)} পাওয়া গেছে। ধন্যবাদ!`
        : "পেমেন্ট পাওয়া গেছে। ধন্যবাদ!",
    },
    PAYMENT_FAILED: {
      title: `অর্ডার ${num}-এর পেমেন্ট হয়নি`,
      body: "আবার চেষ্টা করুন অথবা ক্যাশ অন ডেলিভারি বেছে নিন।",
    },
    REFUNDED: {
      title: `অর্ডার ${num}-এর টাকা ফেরত`,
      body: extra?.amount
        ? `${formatTaka(extra.amount)} ফেরত দেওয়া হয়েছে।`
        : "টাকা ফেরত দেওয়া হয়েছে।",
    },
  };
  const kind: CustomerNotifKind =
    event === "PAID" || event === "PAYMENT_FAILED" || event === "REFUNDED"
      ? "PAYMENT"
      : "ORDER_STATUS";
  let total = 0;
  for (const uid of owners) {
    // নিজের অ্যাকাউন্টের অর্ডার অ্যাকাউন্টে দেখা যায়; একই নম্বরে অতিথি হয়ে করা অর্ডার ট্র্যাক পেজে
    const href =
      o.userId === uid ? `/account/orders/${num}` : `/track-order?order=${encodeURIComponent(num)}`;
    total += await notifyUsers([uid], {
      kind,
      ...msg[event],
      href,
      refKey: `order:${o.id}:${event}${event === "PAYMENT_FAILED" ? `:${Date.now()}` : ""}`,
    });
  }
  return total;
}

/** নিরাপত্তার খবর — সবসময় যায় */
export async function notifySecurity(userId: string, text: string) {
  return notifyUsers([userId], {
    kind: "SECURITY",
    title: "অ্যাকাউন্টের নিরাপত্তা",
    body: `${text} আপনি না করে থাকলে এখনই দোকানে যোগাযোগ করুন।`,
    href: "/account/profile",
    refKey: `security:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
  });
}

const productPrice = (p: { minPrice: unknown; salePrice: unknown; basePrice: unknown }) =>
  Number(p.minPrice) || Number(p.salePrice ?? p.basePrice);

/**
 * ক্রন: পছন্দের পণ্যের দাম কমেছে বা আবার স্টকে এসেছে কিনা — শেষ দেখা দাম/স্টকের সাথে মিলিয়ে।
 * নতুন রাখা পণ্যে প্রথমবার শুধু এখনকার দাম লিখে রাখা।
 */
export async function scanWishlist() {
  const rows = await prisma.wishlistItem.findMany({
    where: { product: { isActive: true }, user: { isBlocked: false, anonymizedAt: null } },
    select: {
      userId: true,
      productId: true,
      lastPrice: true,
      lastInStock: true,
      product: {
        select: {
          slug: true,
          name: true,
          nameBn: true,
          minPrice: true,
          salePrice: true,
          basePrice: true,
          totalStock: true,
        },
      },
    },
    take: 20000,
  });
  let drops = 0;
  let back = 0;
  for (const r of rows) {
    const price = productPrice(r.product);
    const inStock = r.product.totalStock > 0;
    const last = r.lastPrice === null ? null : Number(r.lastPrice);
    const title = r.product.nameBn || r.product.name;
    const href = `/product/${r.product.slug}`;
    if (last !== null && price > 0 && price < last - 0.5 && inStock) {
      drops += await notifyUsers([r.userId], {
        kind: "PRICE_DROP",
        title: `দাম কমেছে: ${title}`,
        body: `${formatTaka(last)} থেকে কমে এখন ${formatTaka(price)}।`,
        href,
        refKey: `price:${r.productId}:${price.toFixed(0)}`,
      });
    }
    if (r.lastInStock === false && inStock) {
      back += await notifyUsers([r.userId], {
        kind: "BACK_IN_STOCK",
        title: `আবার স্টকে: ${title}`,
        body: "আপনার পছন্দের পণ্যটি আবার পাওয়া যাচ্ছে — শেষ হওয়ার আগে অর্ডার করুন।",
        href,
        refKey: `stock:${r.productId}:${new Date().toISOString().slice(0, 10)}`,
      });
    }
    if (last === null || Math.abs(last - price) > 0.001 || r.lastInStock !== inStock)
      await prisma.wishlistItem.update({
        where: { userId_productId: { userId: r.userId, productId: r.productId } },
        data: { lastPrice: price.toFixed(2), lastInStock: inStock },
      });
  }
  return { checked: rows.length, drops, back };
}

/** ৯০ দিনের পুরনো নোটিফিকেশন মোছা */
export async function cleanupCustomerNotifications() {
  const r = await prisma.customerNotification.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - 90 * 864e5) } },
  });
  return r.count;
}

export type Audience = "ALL" | "BUYERS" | "WISHLIST";

/**
 * মালিকের অফার কাদের কাছে যাবে — চালু কাস্টমার অ্যাকাউন্ট, যারা অফার বন্ধ করেননি।
 * BUYERS: অন্তত একটা (বাতিল নয়) অর্ডার — নিজের অ্যাকাউন্টে বা একই নম্বরে।
 * WISHLIST: নির্দিষ্ট পণ্য পছন্দে রেখেছেন।
 */
export async function audienceUsers(audience: Audience, productId?: string | null) {
  const cond =
    audience === "BUYERS"
      ? Prisma.sql`AND EXISTS (SELECT 1 FROM "Order" o WHERE (o."userId" = u.id OR o."customerPhone" = u.phone) AND o.status <> 'CANCELLED')`
      : audience === "WISHLIST"
        ? Prisma.sql`AND EXISTS (SELECT 1 FROM "WishlistItem" w WHERE w."userId" = u.id AND w."productId" = ${productId ?? ""})`
        : Prisma.empty;
  return prisma.$queryRaw<{ id: string; phone: string | null }[]>`
    SELECT u.id, u.phone FROM "User" u
    WHERE u.role = 'CUSTOMER' AND NOT u."isBlocked" AND u."anonymizedAt" IS NULL AND NOT u."offersOptOut"
    ${cond}
    LIMIT 20000`;
}
