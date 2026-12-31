import * as webpush from "web-push";
import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/lib/secrets";

// ফোন/ব্রাউজারে পুশ নোটিফিকেশন (Web Push) — ফ্রি, কোনো বাইরের অ্যাকাউন্ট লাগে না।
// VAPID চাবি প্রথমবার নিজে বানিয়ে সেটিংসে (এনক্রিপ্ট করে) রাখা; চাইলে env-এ VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY।

type Vapid = { publicKey: string; privateKey: string };

let cached: Vapid | null = null;

export async function getVapid(): Promise<Vapid> {
  if (cached) return cached;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    cached = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
    return cached;
  }
  const row = await prisma.setting.findUnique({ where: { key: "push" } });
  const v = (row?.value ?? {}) as { publicKey?: string; privateKey?: string };
  const priv = decryptSecret(v.privateKey);
  if (v.publicKey && priv) {
    cached = { publicKey: v.publicKey, privateKey: priv };
    return cached;
  }
  const keys = webpush.generateVAPIDKeys();
  // দুটো অনুরোধ একসাথে এলে প্রথমটার চাবিই থাকে
  await prisma.setting.upsert({
    where: { key: "push" },
    create: {
      key: "push",
      value: { publicKey: keys.publicKey, privateKey: encryptSecret(keys.privateKey) },
    },
    update: {},
  });
  cached = null;
  return getVapid();
}

// শুধু ব্রাউজারের আসল পুশ সার্ভিস — না হলে যে কেউ আমাদের সার্ভারকে দিয়ে অন্য ঠিকানায় অনুরোধ পাঠাতে পারত
const PUSH_HOSTS = [
  /(^|\.)fcm\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
  /(^|\.)push\.apple\.com$/,
];

export function allowedPushEndpoint(raw: string) {
  try {
    const u = new URL(raw);
    const extra = (process.env.PUSH_ALLOWED_HOSTS ?? "").split(",").filter(Boolean);
    if (extra.includes(u.host)) return true; // শুধু টেস্টের জন্য (env)
    return u.protocol === "https:" && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

export type PushPayload = {
  title: string;
  body: string;
  href?: string | null;
  tag?: string;
  icon?: string | null;
};

/** কাস্টমারদের সব ডিভাইসে পাঠানো; বাতিল হয়ে যাওয়া সাবস্ক্রিপশন মুছে ফেলা */
export async function sendPush(userIds: string[], payload: PushPayload) {
  if (!userIds.length) return { sent: 0, removed: 0 };
  const subs = (
    await prisma.pushSubscription.findMany({ where: { userId: { in: userIds } } })
  ).filter((s) => allowedPushEndpoint(s.endpoint));
  if (!subs.length) return { sent: 0, removed: 0 };
  const vapid = await getVapid();
  // পুশ সার্ভিস https বা mailto চায় — লোকাল (http) হলে mailto
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const subject = site.startsWith("https://") ? site : "mailto:noreply@example.com";
  const body = JSON.stringify(payload);
  let sent = 0;
  const gone: string[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          body,
          { vapidDetails: { subject, ...vapid }, TTL: 60 * 60 * 24, timeout: 10_000 },
        );
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code !== 404 && code !== 410)
          console.error("[push] পাঠানো যায়নি", code, (e as Error).message);
        // ৪০৪/৪১০ = কাস্টমার অনুমতি তুলে নিয়েছেন বা ব্রাউজার বদলেছেন
        if (code === 404 || code === 410) gone.push(s.id);
      }
    }),
  );
  if (gone.length) await prisma.pushSubscription.deleteMany({ where: { id: { in: gone } } });
  if (sent)
    await prisma.pushSubscription.updateMany({
      where: { userId: { in: userIds }, id: { notIn: gone } },
      data: { lastUsedAt: new Date() },
    });
  return { sent, removed: gone.length };
}
