import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getMarketing } from "@/lib/marketing";
import { getIntegrations, isSmsReady } from "@/lib/integrations";
import { getSite } from "@/lib/catalog";
import { sendSms } from "@/lib/sms";
import { unitPrice } from "@/lib/pricing";
import { variantLabel } from "@/lib/cart";

// ফেলে যাওয়া অর্ডার — ক্রন (/api/cron) প্রতি ১৫ মিনিটে এগুলো চালায়।

export const OPEN_STATUSES = ["NEW", "CALLED", "NO_ANSWER"] as const;
export const INCOMPLETE_STATUS: Record<string, string> = {
  NEW: "নতুন",
  CALLED: "ফোন করা হয়েছে",
  NO_ANSWER: "ফোন ধরেননি",
  CONVERTED: "অর্ডার হয়েছে",
  NOT_INTERESTED: "আগ্রহী নন",
};
const KEEP_DAYS = 30;
const SMS_GAP_DAYS = 7; // একই নম্বরে সপ্তাহে একটার বেশি রিকভারি SMS নয়

/** ঢাকার সময় রাত ১০টা থেকে সকাল ৯টা — SMS পাঠানো হয় না */
export function isQuietHour(now = new Date()) {
  const h = (now.getUTCHours() + 6) % 24;
  return h >= 22 || h < 9;
}

export const newRestoreToken = () => randomBytes(12).toString("base64url");

/** লগইন করা কাস্টমারের ফেলে রাখা কার্ট → অসম্পূর্ণ তালিকায় (ফোন নম্বর অ্যাকাউন্ট থেকে) */
export async function scanAbandonedCarts(delayMinutes: number) {
  const before = new Date(Date.now() - delayMinutes * 60 * 1000);
  const after = new Date(Date.now() - 3 * 24 * 3600 * 1000);
  const carts = await prisma.cart.findMany({
    where: {
      userId: { not: null },
      updatedAt: { lt: before, gt: after },
      items: { some: {} },
    },
    take: 50,
    select: {
      id: true,
      user: { select: { id: true, name: true, phone: true } },
      items: {
        select: {
          quantity: true,
          variant: {
            select: {
              id: true,
              color: true,
              size: true,
              price: true,
              product: { select: { name: true, nameBn: true, basePrice: true, salePrice: true } },
            },
          },
        },
      },
    },
  });
  let added = 0;
  for (const c of carts) {
    const phone = c.user?.phone;
    if (!phone) continue;
    // এই নম্বরে আগে থেকেই খোলা খসড়া বা সাম্প্রতিক অর্ডার থাকলে নতুন করে নয়
    const [open, recentOrder] = await Promise.all([
      prisma.incompleteCheckout.findFirst({
        where: {
          OR: [{ phone, status: { in: [...OPEN_STATUSES] } }, { sessionId: `cart:${c.id}` }],
        },
        select: { id: true },
      }),
      prisma.order.findFirst({
        where: { customerPhone: phone, createdAt: { gt: after } },
        select: { id: true },
      }),
    ]);
    if (open || recentOrder) continue;
    const items = c.items.map((i) => {
      const p = i.variant.product;
      return {
        variantId: i.variant.id,
        title: p.nameBn || p.name,
        variantInfo: variantLabel(i.variant),
        quantity: i.quantity,
        price: unitPrice(i.variant.price === null ? null : Number(i.variant.price), {
          basePrice: Number(p.basePrice),
          salePrice: p.salePrice === null ? null : Number(p.salePrice),
        }),
      };
    });
    await prisma.incompleteCheckout.create({
      data: {
        sessionId: `cart:${c.id}`,
        phone,
        name: c.user?.name ?? null,
        items,
        subtotal: items.reduce((s, i) => s + i.price * i.quantity, 0),
        source: "cart",
        userId: c.user?.id ?? null,
      },
    });
    added++;
  }
  return added;
}

/** নির্দিষ্ট সময় পরে একবার SMS — কার্ট ফেরানোর লিংকসহ */
export async function sendRecoverySms(origin: string) {
  const m = await getMarketing();
  if (!m.recovery.smsEnabled) return { sent: 0, skipped: "off" as const };
  if (!isSmsReady(await getIntegrations())) return { sent: 0, skipped: "no-sms" as const };
  if (isQuietHour()) return { sent: 0, skipped: "quiet" as const };
  const due = new Date(Date.now() - m.recovery.delayMinutes * 60 * 1000);
  const oldest = new Date(Date.now() - 2 * 24 * 3600 * 1000); // বেশি পুরনো হলে আর নয়
  const drafts = await prisma.incompleteCheckout.findMany({
    where: {
      status: "NEW",
      smsSentAt: null,
      updatedAt: { lt: due, gt: oldest },
    },
    orderBy: { updatedAt: "asc" },
    take: 30,
  });
  const site = await getSite();
  const gap = new Date(Date.now() - SMS_GAP_DAYS * 24 * 3600 * 1000);
  let sent = 0;
  for (const d of drafts) {
    // আগে দাবি করে নেওয়া — দুটো ক্রন একসাথে চললেও দুবার যাবে না
    const token = d.restoreToken ?? newRestoreToken();
    const claimed = await prisma.incompleteCheckout.updateMany({
      where: { id: d.id, smsSentAt: null },
      data: { smsSentAt: new Date(), restoreToken: token },
    });
    if (claimed.count === 0) continue;
    const already = await prisma.incompleteCheckout.findFirst({
      where: { phone: d.phone, id: { not: d.id }, smsSentAt: { gt: gap } },
      select: { id: true },
    });
    if (already) continue; // এই নম্বরে সম্প্রতি গেছে — চিহ্ন থাকল, SMS নয়
    const first = (d.items as { title?: string }[])[0]?.title ?? "পণ্য";
    const name = first.length > 28 ? `${first.slice(0, 27)}…` : first;
    await sendSms({
      to: d.phone,
      message: `${site.name}: আপনার পছন্দের ${name} এখনো রাখা আছে। অর্ডার শেষ করুন: ${origin}/cart/restore/${token}`,
      purpose: "CART_RECOVERY",
    });
    sent++;
  }
  return { sent };
}

/** ৩০ দিনের পুরনো খসড়া মুছে ফেলা (অর্ডার হয়ে যাওয়াগুলো রিপোর্টের জন্য ৯০ দিন) */
export async function cleanupIncomplete() {
  const now = Date.now();
  const r = await prisma.incompleteCheckout.deleteMany({
    where: {
      OR: [
        { status: { not: "CONVERTED" }, updatedAt: { lt: new Date(now - KEEP_DAYS * 864e5) } },
        { status: "CONVERTED", updatedAt: { lt: new Date(now - 90 * 864e5) } },
      ],
    },
  });
  return r.count;
}
