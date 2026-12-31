import { isDemo } from "@/lib/demo";
import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  getMarketing,
  isGa4ServerReady,
  isMetaServerReady,
  isTiktokServerReady,
  type Marketing,
} from "@/lib/marketing";

// সার্ভার থেকে বিজ্ঞাপন প্ল্যাটফর্মে ইভেন্ট — Meta Conversions API, TikTok Events API, GA4 Measurement Protocol।
// ব্রাউজারের পিক্সেলও একই event_id পাঠায়, তাই প্ল্যাটফর্ম দুটোকে এক ধরে (ডুপ্লিকেট বাদ)।
// কোনো ভুলে অর্ডার আটকায় না — শুধু MarketingEventLog-এ লেখা হয়।

export const META_API_VERSION = process.env.META_API_VERSION || "v26.0";

export type StdEvent =
  "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase" | "Lead" | "Contact";

export type Tracking = {
  fbp?: string | null;
  fbc?: string | null;
  ttp?: string | null;
  ttclid?: string | null;
  gclid?: string | null;
  gaCid?: string | null;
  ip?: string | null;
  ua?: string | null;
  utmContent?: string | null;
  utmTerm?: string | null;
  landing?: string | null;
  url?: string | null;
};

export type ServerEvent = {
  name: StdEvent;
  eventId: string;
  url?: string | null;
  value?: number;
  contents?: { id: string; quantity: number; price: number; name?: string }[];
  contentType?: "product" | "product_group"; // পণ্যের পেজে product_group (ক্যাটালগে গ্রুপ = পণ্য)
  orderId?: string | null; // MarketingEventLog-এ জোড়া
  orderNumber?: string | null;
  user: { phone?: string | null; email?: string | null; externalId?: string | null } & Tracking;
  time?: Date;
};

const sha = (v: string) => createHash("sha256").update(v.trim().toLowerCase()).digest("hex");
/** 017XXXXXXXX → 88017XXXXXXXX (Meta: শুধু অঙ্ক, দেশের কোডসহ) */
const intlPhone = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.startsWith("880") ? d : d.startsWith("0") ? `88${d}` : d;
};

const META_URL = () =>
  process.env.META_GRAPH_URL?.replace(/\/+$/, "") || "https://graph.facebook.com";
const TIKTOK_URL = () =>
  process.env.TIKTOK_EVENTS_URL || "https://business-api.tiktok.com/open_api/v1.3/event/track/";
const GA4_URL = () => process.env.GA4_MP_URL || "https://www.google-analytics.com/mp/collect";

async function alreadySent(platform: string, event: string, eventId: string) {
  return !!(await prisma.marketingEventLog.findFirst({
    where: { platform, event, eventId, status: "SENT" },
    select: { id: true },
  }));
}

async function log(platform: string, e: ServerEvent, ok: boolean, response: string) {
  const data = {
    status: ok ? "SENT" : "FAILED",
    response: response.slice(0, 500),
    orderId: e.orderId ?? null,
  };
  await prisma.marketingEventLog
    .upsert({
      where: { platform_event_eventId: { platform, event: e.name, eventId: e.eventId } },
      update: data,
      create: { platform, event: e.name, eventId: e.eventId, ...data },
    })
    .catch(() => {});
}

async function post(url: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const text = await res.text().catch(() => "");
  return { ok: res.ok, status: res.status, text };
}

async function sendMeta(m: Marketing, e: ServerEvent) {
  const u = e.user;
  const user_data: Record<string, unknown> = {
    country: [sha("bd")],
    ...(u.phone ? { ph: [sha(intlPhone(u.phone))] } : {}),
    ...(u.email ? { em: [sha(u.email)] } : {}),
    ...(u.externalId ? { external_id: [sha(u.externalId)] } : {}),
    ...(u.ip ? { client_ip_address: u.ip } : {}),
    ...(u.ua ? { client_user_agent: u.ua } : {}),
    ...(u.fbp ? { fbp: u.fbp } : {}),
    ...(u.fbc ? { fbc: u.fbc } : {}),
  };
  const custom_data = {
    currency: "BDT",
    ...(e.value !== undefined ? { value: Number(e.value.toFixed(2)) } : {}),
    ...(e.contents?.length
      ? {
          content_type: e.contentType ?? "product",
          content_ids: e.contents.map((c) => c.id),
          contents: e.contents.map((c) => ({
            id: c.id,
            quantity: c.quantity,
            item_price: c.price,
          })),
          num_items: e.contents.reduce((s, c) => s + c.quantity, 0),
        }
      : {}),
    ...(e.orderNumber ? { order_id: e.orderNumber } : {}),
  };
  const body = {
    data: [
      {
        event_name: e.name,
        event_time: Math.floor((e.time ?? new Date()).getTime() / 1000),
        event_id: e.eventId,
        action_source: "website",
        ...(e.url || u.url ? { event_source_url: e.url || u.url } : {}),
        user_data,
        custom_data,
      },
    ],
    ...(m.meta.testEventCode ? { test_event_code: m.meta.testEventCode } : {}),
  };
  const url = `${META_URL()}/${META_API_VERSION}/${m.meta.pixelId}/events?access_token=${encodeURIComponent(m.meta.capiToken)}`;
  return post(url, body);
}

async function sendTiktok(m: Marketing, e: ServerEvent) {
  const u = e.user;
  const body = {
    event_source: "web",
    event_source_id: m.tiktok.pixelId,
    ...(m.tiktok.testEventCode ? { test_event_code: m.tiktok.testEventCode } : {}),
    data: [
      {
        event: e.name,
        event_time: Math.floor((e.time ?? new Date()).getTime() / 1000),
        event_id: e.eventId,
        user: {
          ...(u.phone ? { phone: sha(`+${intlPhone(u.phone)}`) } : {}),
          ...(u.email ? { email: sha(u.email) } : {}),
          ...(u.externalId ? { external_id: sha(u.externalId) } : {}),
          ...(u.ip ? { ip: u.ip } : {}),
          ...(u.ua ? { user_agent: u.ua } : {}),
          ...(u.ttp ? { ttp: u.ttp } : {}),
          ...(u.ttclid ? { ttclid: u.ttclid } : {}),
        },
        properties: {
          currency: "BDT",
          ...(e.value !== undefined ? { value: Number(e.value.toFixed(2)) } : {}),
          ...(e.contents?.length
            ? {
                content_type: e.contentType ?? "product",
                contents: e.contents.map((c) => ({
                  content_id: c.id,
                  quantity: c.quantity,
                  price: c.price,
                  ...(c.name ? { content_name: c.name } : {}),
                })),
              }
            : {}),
          ...(e.orderNumber ? { order_id: e.orderNumber } : {}),
        },
        ...(e.url || u.url ? { page: { url: e.url || u.url } } : {}),
      },
    ],
  };
  const r = await post(TIKTOK_URL(), body, { "Access-Token": m.tiktok.accessToken });
  // TikTok ভুল হলেও 200 দেয় — code 0 মানে ঠিক
  let ok = r.ok;
  try {
    ok = ok && (JSON.parse(r.text) as { code?: number }).code === 0;
  } catch {
    ok = false;
  }
  return { ...r, ok };
}

const GA4_NAME: Partial<Record<StdEvent, string>> = { Purchase: "purchase", Lead: "generate_lead" };

async function sendGa4(m: Marketing, e: ServerEvent) {
  const name = GA4_NAME[e.name];
  if (!name) return null; // বাকিগুলো ব্রাউজারের gtag-ই পাঠায়
  const body = {
    client_id: e.user.gaCid || `${Date.now()}.${Math.floor(Math.random() * 1e9)}`,
    timestamp_micros: (e.time ?? new Date()).getTime() * 1000,
    events: [
      {
        name,
        params: {
          currency: "BDT",
          ...(e.value !== undefined ? { value: Number(e.value.toFixed(2)) } : {}),
          ...(e.orderNumber ? { transaction_id: e.orderNumber } : {}),
          ...(e.contents?.length
            ? {
                items: e.contents.map((c) => ({
                  item_id: c.id,
                  item_name: c.name ?? c.id,
                  price: c.price,
                  quantity: c.quantity,
                })),
              }
            : {}),
        },
      },
    ],
  };
  const url = `${GA4_URL()}?measurement_id=${encodeURIComponent(m.ga4.measurementId)}&api_secret=${encodeURIComponent(m.ga4.apiSecret)}`;
  return post(url, body);
}

/** চালু থাকা সব প্ল্যাটফর্মে পাঠায়; আগে সফলভাবে পাঠানো হলে আবার নয় */
export async function sendServerEvent(e: ServerEvent, marketing?: Marketing) {
  // ডেমো সাইটের ভিজিটরদের অর্ডার বিজ্ঞাপনের হিসাবে যাবে না
  if (isDemo()) return {} as Record<string, boolean>;
  const m = marketing ?? (await getMarketing());
  const jobs: [
    string,
    boolean,
    (m: Marketing, e: ServerEvent) => Promise<{ ok: boolean; status: number; text: string } | null>,
  ][] = [
    ["meta", isMetaServerReady(m), sendMeta],
    ["tiktok", isTiktokServerReady(m), sendTiktok],
    ["ga4", isGa4ServerReady(m), sendGa4],
  ];
  const results: Record<string, boolean> = {};
  await Promise.all(
    jobs.map(async ([platform, ready, fn]) => {
      if (!ready || (await alreadySent(platform, e.name, e.eventId))) return;
      try {
        const r = await fn(m, e);
        if (!r) return;
        results[platform] = r.ok;
        await log(platform, e, r.ok, `${r.status} ${r.text}`);
      } catch (err) {
        results[platform] = false;
        await log(platform, e, false, (err as Error).message);
      }
    }),
  );
  return results;
}

export const newEventId = () => randomUUID();
