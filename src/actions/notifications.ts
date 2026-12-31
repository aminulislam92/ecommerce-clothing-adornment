"use server";

import { z } from "zod";
import type { CustomerNotifKind } from "@/generated/prisma/client";
import { getCurrentUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { allowedPushEndpoint as allowedEndpoint, getVapid } from "@/lib/push";
import { rateLimit } from "@/lib/rate-limit";

export type NotifItem = {
  id: string;
  kind: CustomerNotifKind;
  title: string;
  body: string;
  href: string | null;
  read: boolean;
  at: string;
};

const me = async () => {
  const u = await getCurrentUser();
  return u && u.role === "CUSTOMER" ? u : null;
};

export type BellData =
  | { who: "customer"; unread: number; items: NotifItem[] }
  | { who: "guest" | "staff"; unread: 0; items: [] };

/** বেলের জন্য — না-পড়া সংখ্যা আর শেষ কয়েকটা; অতিথি বা স্টাফ হলে শুধু কে, সেটা */
export async function myNotifications(limit = 8): Promise<BellData> {
  const u = await getCurrentUser();
  if (!u) return { who: "guest", unread: 0, items: [] };
  if (u.role !== "CUSTOMER") return { who: "staff", unread: 0, items: [] };
  const user = u;
  const take = Math.min(Math.max(Number(limit) || 8, 1), 50);
  const [unread, rows] = await Promise.all([
    prisma.customerNotification.count({ where: { userId: user.id, readAt: null } }),
    prisma.customerNotification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take,
    }),
  ]);
  return {
    who: "customer",
    unread,
    items: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      body: r.body,
      href: r.href,
      read: !!r.readAt,
      at: r.createdAt.toISOString(),
    })),
  };
}

export async function markNotificationRead(id: string) {
  const user = await me();
  if (!user || typeof id !== "string") return { ok: false };
  await prisma.customerNotification.updateMany({
    where: { id, userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  return { ok: true };
}

export async function markAllNotificationsRead() {
  const user = await me();
  if (!user) return { ok: false };
  await prisma.customerNotification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  return { ok: true };
}

/** অফার/খবরের নোটিফিকেশন চালু/বন্ধ (অর্ডার আর নিরাপত্তার গুলো সবসময় আসে) */
export async function setOffersOptOut(optOut: boolean) {
  const user = await me();
  if (!user || typeof optOut !== "boolean") return { ok: false };
  await prisma.user.update({ where: { id: user.id }, data: { offersOptOut: optOut } });
  return { ok: true };
}

// ── ফোনে পুশ ──

export async function pushPublicKey() {
  return (await getVapid()).publicKey;
}

const subSchema = z.object({
  endpoint: z.string().max(1000).refine(allowedEndpoint, "অচেনা পুশ সার্ভিস"),
  keys: z.object({
    p256dh: z.string().min(20).max(200),
    auth: z.string().min(8).max(100),
  }),
  userAgent: z.string().max(300).optional(),
});

export async function savePushSubscription(input: unknown) {
  const user = await me();
  if (!user) return { ok: false, error: "লগইন করুন" };
  if (!rateLimit(`push-sub:${user.id}`, 20, 60 * 60 * 1000).ok)
    return { ok: false, error: "একটু পরে চেষ্টা করুন" };
  const p = subSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "এই ব্রাউজারে পুশ চালু করা গেল না" };
  // একজনের ১০টার বেশি ডিভাইস নয়
  if ((await prisma.pushSubscription.count({ where: { userId: user.id } })) >= 10) {
    const oldest = await prisma.pushSubscription.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
    });
    if (oldest) await prisma.pushSubscription.delete({ where: { id: oldest.id } });
  }
  await prisma.pushSubscription.upsert({
    where: { endpoint: p.data.endpoint },
    create: {
      userId: user.id,
      endpoint: p.data.endpoint,
      p256dh: p.data.keys.p256dh,
      auth: p.data.keys.auth,
      userAgent: p.data.userAgent ?? null,
    },
    update: { userId: user.id, p256dh: p.data.keys.p256dh, auth: p.data.keys.auth },
  });
  return { ok: true };
}

export async function removePushSubscription(endpoint: string) {
  const user = await me();
  if (!user || typeof endpoint !== "string") return { ok: false };
  await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: user.id } });
  return { ok: true };
}
