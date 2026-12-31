"use server";

import { DEMO_SAVE_MSG, isDemoAccount } from "@/lib/demo";
import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import {
  BING_VERIFY,
  GOOGLE_VERIFY,
  getMarketing,
  isGa4ServerReady,
  saveMarketing,
  verificationCode,
} from "@/lib/marketing";
import { newEventId, sendServerEvent } from "@/lib/server-events";
import { prisma } from "@/lib/prisma";
import type { ActionResult } from "@/lib/action-result";

const t = (n: number) => z.string().trim().max(n).optional().default("");
const url = z
  .string()
  .trim()
  .max(300)
  .optional()
  .default("")
  .refine((v) => !v || /^https:\/\/[^\s]+$/.test(v), "https:// দিয়ে শুরু লিংক দিন");

const schema = z.object({
  meta: z.object({
    enabled: z.boolean(),
    pixelId: t(30).refine((v) => !v || /^\d{5,20}$/.test(v), "Pixel ID শুধু সংখ্যা"),
    capiToken: t(500),
    testEventCode: t(40),
    purchaseMode: z.enum(["order", "delivered"]),
    domainVerification: t(64).refine(
      (v) => !v || /^[a-z0-9]{10,64}$/.test(v),
      "শুধু কোডটা দিন (meta ট্যাগের content)",
    ),
  }),
  ga4: z.object({
    enabled: z.boolean(),
    measurementId: t(20).refine(
      (v) => !v || /^G-[A-Z0-9]{4,15}$/.test(v),
      "G- দিয়ে শুরু Measurement ID",
    ),
    apiSecret: t(200),
  }),
  tiktok: z.object({
    enabled: z.boolean(),
    pixelId: t(30).refine(
      (v) => !v || /^[A-Z0-9]{10,30}$/.test(v),
      "TikTok Pixel ID (বড় হাতের অক্ষর ও সংখ্যা)",
    ),
    accessToken: t(500),
    testEventCode: t(40),
  }),
  social: z.object({ facebook: url, instagram: url, tiktok: url, youtube: url }),
  seo: z.object({
    googleVerification: t(400)
      .transform(verificationCode)
      .refine((v) => !v || GOOGLE_VERIFY.test(v), "Search Console-এর HTML tag-এর content কোডটা দিন"),
    bingVerification: t(400)
      .transform((v) => verificationCode(v).toUpperCase())
      .refine((v) => !v || BING_VERIFY.test(v), "Bing-এর msvalidate.01 ট্যাগের content কোডটা দিন"),
  }),
  feed: z.object({ enabled: z.boolean() }),
  recovery: z.object({
    smsEnabled: z.boolean(),
    delayMinutes: z.coerce.number().int().min(15, "অন্তত ১৫ মিনিট").max(1440),
  }),
});

async function admin() {
  const u = await getCurrentUser();
  return u && can(u.role, "settings:manage") ? u : null;
}

export async function saveMarketingSettings(input: unknown): Promise<ActionResult> {
  const user = await admin();
  if (!user) return { ok: false, error: "অনুমতি নেই" };
  if (isDemoAccount(user)) return { ok: false, error: DEMO_SAVE_MSG };
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const i of parsed.error.issues) (fieldErrors[i.path.join(".")] ??= []).push(i.message);
    return { ok: false, error: "লাল চিহ্নিত ঘর ঠিক করুন", fieldErrors };
  }
  await saveMarketing(parsed.data);
  updateTag("settings"); // দোকানের পেজে নতুন Pixel ID
  refresh();
  return { ok: true, message: "মার্কেটিং সেটিংস সেভ হয়েছে" };
}

/** সার্ভার থেকে একটা পরীক্ষার ইভেন্ট — টেস্ট কোড দেওয়া থাকলে Events Manager-এর "Test events"-এ দেখা যায় */
export async function sendTestMarketingEvent(): Promise<ActionResult> {
  if (!(await admin())) return { ok: false, error: "অনুমতি নেই" };
  const m = await getMarketing();
  const eventId = `test-${newEventId()}`;
  const r = await sendServerEvent(
    {
      name: "ViewContent",
      eventId,
      value: 100,
      contents: [{ id: "test-product", quantity: 1, price: 100, name: "পরীক্ষা" }],
      user: { phone: "01700000000", ip: "103.0.0.1", ua: "Mozilla/5.0 (test)" },
    },
    m,
  );
  const names: Record<string, string> = { meta: "Meta", tiktok: "TikTok", ga4: "GA4" };
  const order = ["meta", "tiktok", "ga4"];
  const entries = Object.entries(r).sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
  if (!entries.length)
    return {
      ok: false,
      error: "কোনো প্ল্যাটফর্মের সার্ভার টোকেন বসানো নেই (Meta CAPI / TikTok Events API)",
    };
  const failed = entries.filter(([, ok]) => !ok).map(([p]) => names[p]);
  if (failed.length) {
    const last = await prisma.marketingEventLog.findFirst({
      where: { eventId, status: "FAILED" },
      orderBy: { createdAt: "desc" },
    });
    return { ok: false, error: `${failed.join(", ")}: ${last?.response?.slice(0, 160) ?? "ব্যর্থ"}` };
  }
  return {
    ok: true,
    message: `${entries.map(([p]) => names[p]).join(", ")}-এ পাঠানো হয়েছে — Events Manager-এ মিলিয়ে দেখুন${
      isGa4ServerReady(m) ? "। GA4-এ সার্ভার থেকে শুধু বিক্রি আর Lead যায়, তাই পরীক্ষা নয়" : ""
    }`,
  };
}
