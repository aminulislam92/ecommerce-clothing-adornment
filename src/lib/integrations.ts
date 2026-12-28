import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/lib/secrets";

// কুরিয়ার ও SMS-এর চাবি — Setting টেবিলে "integrations" কী-তে, গোপন ঘরগুলো এনক্রিপ্ট করা।
// .env-এ থাকলে সেটাও চলে (সার্ভারে আগে থেকে বসানো থাকলে)।

export type SmsProvider = "none" | "bulksmsbd" | "smsnetbd";

export type Integrations = {
  steadfast: { apiKey: string; secretKey: string; webhookToken: string };
  pathao: {
    clientId: string;
    clientSecret: string;
    username: string;
    password: string;
    storeId: string;
    sandbox: boolean;
    webhookSecret: string;
  };
  sms: {
    provider: SmsProvider;
    apiKey: string;
    senderId: string;
    ownerPhone: string; // নতুন অর্ডারের খবর যাবে
    notifyOwnerNewOrder: boolean;
    notifyCustomerConfirmed: boolean;
    notifyCustomerShipped: boolean;
  };
  // ইমেইল (SMTP) — OTP ও নিরাপত্তার খবর। cPanel-এর মেইল, Brevo, Resend — যেকোনোটা
  email: {
    host: string;
    port: number;
    secure: boolean; // 465 হলে true, 587 হলে false (STARTTLS)
    user: string;
    password: string;
    fromEmail: string;
    fromName: string;
  };
  // অনলাইন পেমেন্ট — কার্ড, বিকাশ, নগদ, রকেট, ব্যাংক
  sslcommerz: { storeId: string; storePassword: string; live: boolean; enabled: boolean };
  defaultCourier: "steadfast" | "pathao";
};

// গোপন ঘর — সেভের সময় এনক্রিপ্ট, পড়ার সময় ডিক্রিপ্ট
const SECRET_FIELDS = {
  steadfast: ["apiKey", "secretKey", "webhookToken"],
  pathao: ["clientSecret", "password", "webhookSecret"],
  sms: ["apiKey"],
  email: ["password"],
  sslcommerz: ["storePassword"],
} as const;

type Stored = Record<string, Record<string, unknown> | unknown>;

const str = (v: unknown) => (typeof v === "string" ? v : "");
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

export async function getIntegrations(): Promise<Integrations> {
  const row = await prisma.setting.findUnique({ where: { key: "integrations" } });
  const s = (row?.value ?? {}) as Stored;
  const sec = (group: string, field: string) =>
    decryptSecret(str((s[group] as Record<string, unknown>)?.[field]));
  const plain = (group: string, field: string) =>
    str((s[group] as Record<string, unknown>)?.[field]);
  const env = process.env;
  const smsGroup = (s.sms ?? {}) as Record<string, unknown>;
  const emailGroup = (s.email ?? {}) as Record<string, unknown>;
  const port = Number(emailGroup.port ?? env.SMTP_PORT ?? 465);
  return {
    steadfast: {
      apiKey: sec("steadfast", "apiKey") || env.STEADFAST_API_KEY || "",
      secretKey: sec("steadfast", "secretKey") || env.STEADFAST_SECRET_KEY || "",
      webhookToken: sec("steadfast", "webhookToken"),
    },
    pathao: {
      clientId: plain("pathao", "clientId"),
      clientSecret: sec("pathao", "clientSecret"),
      username: plain("pathao", "username"),
      password: sec("pathao", "password"),
      storeId: plain("pathao", "storeId"),
      sandbox: bool((s.pathao as Record<string, unknown>)?.sandbox, false),
      webhookSecret: sec("pathao", "webhookSecret"),
    },
    sms: {
      provider: (["bulksmsbd", "smsnetbd"].includes(str(smsGroup.provider))
        ? smsGroup.provider
        : env.SMS_API_KEY
          ? "bulksmsbd"
          : "none") as SmsProvider,
      apiKey: sec("sms", "apiKey") || env.SMS_API_KEY || "",
      senderId: plain("sms", "senderId") || env.SMS_SENDER_ID || "",
      ownerPhone: plain("sms", "ownerPhone"),
      notifyOwnerNewOrder: bool(smsGroup.notifyOwnerNewOrder, true),
      notifyCustomerConfirmed: bool(smsGroup.notifyCustomerConfirmed, true),
      notifyCustomerShipped: bool(smsGroup.notifyCustomerShipped, true),
    },
    email: {
      host: plain("email", "host") || env.SMTP_HOST || "",
      port: Number.isInteger(port) && port > 0 && port < 65536 ? port : 465,
      secure: bool(emailGroup.secure, (env.SMTP_SECURE ?? "true") !== "false"),
      user: plain("email", "user") || env.SMTP_USER || "",
      password: sec("email", "password") || env.SMTP_PASS || "",
      fromEmail: plain("email", "fromEmail") || env.SMTP_FROM || "",
      fromName: plain("email", "fromName"),
    },
    sslcommerz: {
      storeId: plain("sslcommerz", "storeId") || env.SSLCZ_STORE_ID || "",
      storePassword: sec("sslcommerz", "storePassword") || env.SSLCZ_STORE_PASS || "",
      live: bool((s.sslcommerz as Record<string, unknown>)?.live, env.SSLCZ_IS_LIVE === "true"),
      enabled: bool((s.sslcommerz as Record<string, unknown>)?.enabled, false),
    },
    defaultCourier: str(s.defaultCourier) === "pathao" ? "pathao" : "steadfast",
  };
}

/**
 * ফর্ম থেকে সেভ — গোপন ঘর খালি পাঠালে আগেরটা থাকে (স্ক্রিনে আসল চাবি কখনো ফেরত যায় না)।
 * webhook টোকেন না থাকলে নিজে তৈরি হয়।
 */
export async function saveIntegrations(next: Integrations) {
  const current = await getIntegrations();
  const merged: Integrations = structuredClone(next);
  for (const [group, fields] of Object.entries(SECRET_FIELDS)) {
    for (const f of fields) {
      const g = merged[group as keyof typeof SECRET_FIELDS] as Record<string, unknown>;
      const c = current[group as keyof typeof SECRET_FIELDS] as Record<string, unknown>;
      if (!g[f]) g[f] = c[f];
    }
  }
  if (!merged.steadfast.webhookToken)
    merged.steadfast.webhookToken = randomBytes(24).toString("hex");

  const stored: Stored = structuredClone(merged) as unknown as Stored;
  for (const [group, fields] of Object.entries(SECRET_FIELDS)) {
    const g = stored[group] as Record<string, unknown>;
    for (const f of fields) g[f] = g[f] ? encryptSecret(String(g[f])) : "";
  }
  await prisma.setting.upsert({
    where: { key: "integrations" },
    update: { value: stored as object },
    create: { key: "integrations", value: stored as object },
  });
  return merged;
}

export const isSteadfastReady = (i: Integrations) =>
  !!(i.steadfast.apiKey && i.steadfast.secretKey);
export const isPathaoReady = (i: Integrations) =>
  !!(
    i.pathao.clientId &&
    i.pathao.clientSecret &&
    i.pathao.username &&
    i.pathao.password &&
    i.pathao.storeId
  );
export const isEmailReady = (i: Integrations) => !!(i.email.host && i.email.fromEmail);
export const isSmsReady = (i: Integrations) => i.sms.provider !== "none" && !!i.sms.apiKey;
export const isSslczReady = (i: Integrations) =>
  !!(i.sslcommerz.storeId && i.sslcommerz.storePassword);
/** চেকআউটে অনলাইন পেমেন্ট দেখাবে কিনা */
export const isOnlinePaymentOn = (i: Integrations) => isSslczReady(i) && i.sslcommerz.enabled;
