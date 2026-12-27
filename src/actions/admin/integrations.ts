"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { BD_PHONE_REGEX } from "@/lib/format";
import {
  getIntegrations,
  saveIntegrations,
  isPathaoReady,
  isSmsReady,
  isSslczReady,
  isSteadfastReady,
} from "@/lib/integrations";
import { createSession } from "@/lib/payment/sslcommerz";
import { siteOrigin } from "@/lib/payment/online";
import { steadfastBalance } from "@/lib/courier/steadfast";
import { pathaoTest } from "@/lib/courier/pathao";
import { sendSms, smsBalance } from "@/lib/sms";
import { validationError, type ActionResult } from "@/lib/action-result";
import { normalizePhone } from "@/validations/checkout";

const t = (max: number) => z.string().trim().max(max);
const phoneOpt = z
  .string()
  .transform(normalizePhone)
  .pipe(z.string().regex(/^(01[3-9]\d{8})?$/, "সঠিক মোবাইল নম্বর দিন"));

const schema = z.object({
  defaultCourier: z.enum(["steadfast", "pathao"]),
  steadfast: z.object({ apiKey: t(200), secretKey: t(200) }),
  pathao: z.object({
    clientId: t(200),
    clientSecret: t(300),
    username: t(200),
    password: t(200),
    storeId: z
      .string()
      .trim()
      .regex(/^\d{0,12}$/, "স্টোর ID শুধু সংখ্যা"),
    sandbox: z.boolean(),
    webhookSecret: t(200),
  }),
  sms: z.object({
    provider: z.enum(["none", "bulksmsbd", "smsnetbd"]),
    apiKey: t(300),
    senderId: t(30),
    ownerPhone: phoneOpt,
    notifyOwnerNewOrder: z.boolean(),
    notifyCustomerConfirmed: z.boolean(),
    notifyCustomerShipped: z.boolean(),
  }),
  sslcommerz: z.object({
    storeId: t(100),
    storePassword: t(200),
    live: z.boolean(),
    enabled: z.boolean(),
  }),
});
export type IntegrationsInput = z.input<typeof schema>;

async function admin() {
  const user = await getCurrentUser();
  return user && can(user.role, "settings:manage") ? user : null;
}

export async function saveIntegrationSettings(input: IntegrationsInput): Promise<ActionResult> {
  if (!(await admin())) return { ok: false, error: "অনুমতি নেই" };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const d = parsed.data;
  await saveIntegrations({
    defaultCourier: d.defaultCourier,
    steadfast: { ...d.steadfast, webhookToken: "" },
    pathao: d.pathao,
    sms: d.sms,
    sslcommerz: d.sslcommerz,
  });
  refresh();
  return { ok: true, message: "সেভ হয়েছে" };
}

/** "কানেকশন পরীক্ষা" — চাবি ঠিক আছে কিনা */
export async function testIntegration(
  kind: "steadfast" | "pathao" | "sms" | "sslcommerz",
): Promise<ActionResult> {
  if (!(await admin())) return { ok: false, error: "অনুমতি নেই" };
  const i = await getIntegrations();
  let r: { ok: boolean; text: string };
  if (kind === "steadfast")
    r = isSteadfastReady(i)
      ? await steadfastBalance(i.steadfast)
      : { ok: false, text: "আগে API Key ও Secret সেভ করুন" };
  else if (kind === "pathao")
    r = isPathaoReady(i)
      ? await pathaoTest(i.pathao)
      : { ok: false, text: "আগে সব ঘর পূরণ করে সেভ করুন" };
  else if (kind === "sslcommerz") {
    if (!isSslczReady(i)) r = { ok: false, text: "আগে Store ID ও Store Password সেভ করুন" };
    else {
      // ১০ টাকার একটা সেশন খুলে দেখা — কেউ পেমেন্ট না করলে কিছুই হয় না
      const origin = await siteOrigin();
      const s = await createSession(i.sslcommerz, {
        tranId: `TEST-${Date.now()}`,
        amount: 10,
        successUrl: `${origin}/`,
        failUrl: `${origin}/`,
        cancelUrl: `${origin}/`,
        ipnUrl: `${origin}/api/payment/sslcommerz/ipn`,
        customer: { name: "Test", phone: "01700000000", address: "Test", city: "Dhaka" },
        productName: "Connection test",
        itemCount: 1,
        orderId: "test",
      });
      r = s.ok
        ? {
            ok: true,
            text: `সংযোগ ঠিক আছে (${i.sslcommerz.live ? "আসল" : "sandbox"} মোড)`,
          }
        : { ok: false, text: s.error };
    }
  } else
    r = isSmsReady(i)
      ? await smsBalance(i.sms)
      : { ok: false, text: "আগে প্রোভাইডার ও API Key সেভ করুন" };
  return r.ok ? { ok: true, message: r.text } : { ok: false, error: r.text };
}

export async function sendTestSms(phone: string): Promise<ActionResult> {
  if (!(await admin())) return { ok: false, error: "অনুমতি নেই" };
  const p = normalizePhone(phone);
  if (!BD_PHONE_REGEX.test(p)) return { ok: false, error: "সঠিক মোবাইল নম্বর দিন" };
  const r = await sendSms({
    to: p,
    message: "পরীক্ষামূলক SMS — আপনার দোকানের SMS ঠিকমতো কাজ করছে।",
    purpose: "TEST",
  });
  refresh();
  return r.status === "SENT"
    ? { ok: true, message: "SMS পাঠানো হয়েছে" }
    : r.status === "LOGGED"
      ? { ok: true, message: "প্রোভাইডার সেট নেই — SMS শুধু লগে লেখা হয়েছে" }
      : { ok: false, error: `পাঠানো যায়নি: ${r.response}` };
}
