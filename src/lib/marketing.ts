import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/lib/secrets";

// বিজ্ঞাপন ও ট্র্যাকিংয়ের সেটিংস — Setting টেবিলের "marketing" কী-তে, টোকেনগুলো এনক্রিপ্ট করা।
// ব্রাউজারে যা যায় (Pixel ID, লিংক) সেটা getMarketingPublic() — ক্যাশ করা, টোকেন কখনো নয়।

export type PurchaseMode = "order" | "delivered";

export type Marketing = {
  meta: {
    enabled: boolean;
    pixelId: string;
    capiToken: string;
    testEventCode: string;
    purchaseMode: PurchaseMode; // ক্যাশ অন ডেলিভারিতে Purchase কখন
    domainVerification: string;
  };
  ga4: { enabled: boolean; measurementId: string; apiSecret: string };
  tiktok: { enabled: boolean; pixelId: string; accessToken: string; testEventCode: string };
  social: { facebook: string; instagram: string; tiktok: string; youtube: string };
  // Google Search Console / Bing Webmaster-এর মালিকানা যাচাইয়ের কোড (meta ট্যাগের content)
  seo: { googleVerification: string; bingVerification: string };
  feed: { enabled: boolean };
  recovery: { smsEnabled: boolean; delayMinutes: number };
};

const SECRETS = { meta: ["capiToken"], ga4: ["apiSecret"], tiktok: ["accessToken"] } as const;

type Raw = Record<string, Record<string, unknown> | undefined>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const bool = (v: unknown, d = false) => (typeof v === "boolean" ? v : d);

function parse(raw: Raw, withSecrets: boolean): Marketing {
  const g = (k: string) => raw[k] ?? {};
  const sec = (k: string, f: string) => (withSecrets ? decryptSecret(str(g(k)[f])) : "");
  const delay = Number(g("recovery").delayMinutes);
  return {
    meta: {
      enabled: bool(g("meta").enabled),
      pixelId: str(g("meta").pixelId),
      capiToken: sec("meta", "capiToken"),
      testEventCode: str(g("meta").testEventCode),
      purchaseMode: g("meta").purchaseMode === "delivered" ? "delivered" : "order",
      domainVerification: str(g("meta").domainVerification),
    },
    ga4: {
      enabled: bool(g("ga4").enabled),
      measurementId: str(g("ga4").measurementId),
      apiSecret: sec("ga4", "apiSecret"),
    },
    tiktok: {
      enabled: bool(g("tiktok").enabled),
      pixelId: str(g("tiktok").pixelId),
      accessToken: sec("tiktok", "accessToken"),
      testEventCode: str(g("tiktok").testEventCode),
    },
    social: {
      facebook: str(g("social").facebook),
      instagram: str(g("social").instagram),
      tiktok: str(g("social").tiktok),
      youtube: str(g("social").youtube),
    },
    seo: {
      googleVerification: str(g("seo").googleVerification),
      bingVerification: str(g("seo").bingVerification),
    },
    feed: { enabled: bool(g("feed").enabled, true) },
    recovery: {
      smsEnabled: bool(g("recovery").smsEnabled),
      delayMinutes: Number.isFinite(delay) && delay >= 15 ? Math.min(delay, 24 * 60) : 60,
    },
  };
}

async function readRaw(): Promise<Raw> {
  const row = await prisma.setting.findUnique({ where: { key: "marketing" } });
  return (row?.value ?? {}) as Raw;
}

/** সার্ভারের জন্য — টোকেনসহ (কখনো ব্রাউজারে পাঠাবেন না) */
export async function getMarketing(): Promise<Marketing> {
  return parse(await readRaw(), true);
}

export const GOOGLE_VERIFY = /^[A-Za-z0-9_-]{20,100}$/;
export const BING_VERIFY = /^[A-F0-9]{20,64}$/;

/** কেউ পুরো meta ট্যাগ পেস্ট করলে শুধু content অংশটা */
export function verificationCode(v: string) {
  const m = /content\s*=\s*["']([^"']+)["']/i.exec(v);
  return (m ? m[1] : v).trim();
}

export type MarketingPublic = {
  metaPixelId: string | null;
  ga4Id: string | null;
  tiktokPixelId: string | null;
  domainVerification: string | null;
  googleVerification: string | null;
  bingVerification: string | null;
  social: Marketing["social"];
  purchaseMode: PurchaseMode;
};

/** দোকানের প্রতিটি পেজে লাগে — ক্যাশ করা, সেটিংস সেভে খালি হয় */
export async function getMarketingPublic(): Promise<MarketingPublic> {
  "use cache";
  cacheTag("settings");
  cacheLife("hours");
  const m = parse(await readRaw(), false);
  return {
    metaPixelId: m.meta.enabled && /^\d{5,20}$/.test(m.meta.pixelId) ? m.meta.pixelId : null,
    ga4Id:
      m.ga4.enabled && /^G-[A-Z0-9]{4,15}$/.test(m.ga4.measurementId) ? m.ga4.measurementId : null,
    tiktokPixelId:
      m.tiktok.enabled && /^[A-Z0-9]{10,30}$/.test(m.tiktok.pixelId) ? m.tiktok.pixelId : null,
    domainVerification: /^[a-z0-9]{10,64}$/.test(m.meta.domainVerification)
      ? m.meta.domainVerification
      : null,
    googleVerification: GOOGLE_VERIFY.test(m.seo.googleVerification)
      ? m.seo.googleVerification
      : null,
    bingVerification: BING_VERIFY.test(m.seo.bingVerification) ? m.seo.bingVerification : null,
    social: m.social,
    purchaseMode: m.meta.purchaseMode,
  };
}

/** ফাঁকা গোপন ঘর = আগেরটাই থাকবে; "-" দিলে মুছে যাবে */
export async function saveMarketing(next: Marketing) {
  const prev = await readRaw();
  const out: Record<string, Record<string, unknown>> = {};
  for (const [group, values] of Object.entries(next) as [string, Record<string, unknown>][]) {
    out[group] = { ...values };
    for (const f of (SECRETS as Record<string, readonly string[]>)[group] ?? []) {
      const v = str(values[f]);
      out[group][f] = v === "-" ? "" : v ? encryptSecret(v) : (prev[group]?.[f] ?? "");
    }
  }
  await prisma.setting.upsert({
    where: { key: "marketing" },
    update: { value: out as object },
    create: { key: "marketing", value: out as object },
  });
}

export const isMetaServerReady = (m: Marketing) =>
  m.meta.enabled && !!m.meta.pixelId && !!m.meta.capiToken;
export const isTiktokServerReady = (m: Marketing) =>
  m.tiktok.enabled && !!m.tiktok.pixelId && !!m.tiktok.accessToken;
export const isGa4ServerReady = (m: Marketing) =>
  m.ga4.enabled && !!m.ga4.measurementId && !!m.ga4.apiSecret;
