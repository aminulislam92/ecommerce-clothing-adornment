import { DEMO_SEND_NOTE, isDemo } from "@/lib/demo";
import { prisma } from "@/lib/prisma";
import { getIntegrations, isSmsReady, type Integrations } from "@/lib/integrations";

// SMS পাঠানো — প্রোভাইডার না থাকলে শুধু লগে লেখা (ডেমো ও টেস্টে কিছু খরচ হয় না)।
// বাংলা SMS: ৭০ অক্ষরে এক পার্ট, তাই বার্তা ছোট রাখা।

type SendResult = { ok: boolean; status: "SENT" | "FAILED" | "LOGGED"; response: string };

// পরীক্ষার জন্য বদলানো যায়
const BULKSMSBD_BASE = (process.env.BULKSMSBD_BASE_URL || "https://bulksmsbd.net/api").replace(
  /\/+$/,
  "",
);

const toIntl = (phone: string) => `88${phone.replace(/^\+?88/, "")}`;

async function viaProvider(
  cfg: Integrations["sms"],
  to: string,
  message: string,
): Promise<SendResult> {
  try {
    if (cfg.provider === "bulksmsbd") {
      // bulksmsbd.net — response_code 202 = জমা হয়েছে
      const body = new URLSearchParams({
        api_key: cfg.apiKey,
        type: "text",
        number: toIntl(to),
        senderid: cfg.senderId,
        message,
      });
      const res = await fetch(`${BULKSMSBD_BASE}/smsapi`, {
        method: "POST",
        body,
        signal: AbortSignal.timeout(15000),
      });
      const text = await res.text();
      let code: unknown;
      try {
        code = (JSON.parse(text) as { response_code?: unknown }).response_code;
      } catch {}
      return {
        ok: Number(code) === 202,
        status: Number(code) === 202 ? "SENT" : "FAILED",
        response: text.slice(0, 500),
      };
    }
    if (cfg.provider === "smsnetbd") {
      // sms.net.bd (Alpha) — error 0 = সফল
      const body = new URLSearchParams({ api_key: cfg.apiKey, msg: message, to: toIntl(to) });
      if (cfg.senderId) body.set("sender_id", cfg.senderId);
      const res = await fetch("https://api.sms.net.bd/sendsms", {
        method: "POST",
        body,
        signal: AbortSignal.timeout(15000),
      });
      const text = await res.text();
      let err: unknown;
      try {
        err = (JSON.parse(text) as { error?: unknown }).error;
      } catch {}
      return {
        ok: Number(err) === 0,
        status: Number(err) === 0 ? "SENT" : "FAILED",
        response: text.slice(0, 500),
      };
    }
  } catch (e) {
    return {
      ok: false,
      status: "FAILED",
      response: e instanceof Error ? e.message : "নেটওয়ার্ক সমস্যা",
    };
  }
  return { ok: false, status: "FAILED", response: "প্রোভাইডার বাছাই করা নেই" };
}

/** SMS পাঠায় ও লগ রাখে — কখনো exception ছোড়ে না, যাতে অর্ডার আটকে না যায় */
export async function sendSms(opts: {
  to: string;
  message: string;
  purpose: string;
  orderId?: string;
}) {
  try {
    const cfg = (await getIntegrations()).sms;
    const result: SendResult = isDemo()
      ? { ok: true, status: "LOGGED", response: DEMO_SEND_NOTE }
      : isSmsReady({ sms: cfg } as Integrations)
        ? await viaProvider(cfg, opts.to, opts.message)
        : { ok: true, status: "LOGGED", response: "SMS প্রোভাইডার সেট করা নেই — শুধু লগ" };
    await prisma.smsLog.create({
      data: {
        to: opts.to,
        // কোড খাতায় নয় — অ্যাডমিন বা স্টাফ খাতা দেখে কারো অ্যাকাউন্টে ঢুকতে পারবেন না
        message: opts.purpose.startsWith("OTP")
          ? opts.message.replace(/(?<![0-9০-৯])[0-9০-৯]{4,8}(?![0-9০-৯])/g, "******")
          : opts.message,
        provider: cfg.provider,
        status: result.status,
        response: result.response,
        purpose: opts.purpose,
        orderId: opts.orderId ?? null,
      },
    });
    if (result.status === "LOGGED") console.info(`[sms] (লগ) ${opts.to}: ${opts.message}`);
    return result;
  } catch (e) {
    console.error("[sms] ব্যর্থ", e);
    return { ok: false, status: "FAILED" as const, response: "অভ্যন্তরীণ সমস্যা" };
  }
}

/** ব্যালান্স — সেটিংসে "কানেকশন পরীক্ষা" */
export async function smsBalance(cfg: Integrations["sms"]): Promise<{ ok: boolean; text: string }> {
  try {
    if (cfg.provider === "bulksmsbd") {
      const res = await fetch(
        `${BULKSMSBD_BASE}/getBalanceApi?api_key=${encodeURIComponent(cfg.apiKey)}`,
        {
          signal: AbortSignal.timeout(15000),
        },
      );
      const text = await res.text();
      const j = JSON.parse(text) as { response_code?: number; balance?: number | string };
      return j.balance !== undefined
        ? { ok: true, text: `ব্যালান্স ৳${j.balance}` }
        : { ok: false, text: text.slice(0, 200) };
    }
    if (cfg.provider === "smsnetbd") {
      const res = await fetch(
        `https://api.sms.net.bd/user/balance/?api_key=${encodeURIComponent(cfg.apiKey)}`,
        {
          signal: AbortSignal.timeout(15000),
        },
      );
      const j = (await res.json()) as { error?: number; msg?: string; data?: { balance?: string } };
      return j.error === 0
        ? { ok: true, text: `ব্যালান্স ৳${j.data?.balance}` }
        : { ok: false, text: j.msg ?? "ব্যর্থ" };
    }
    return { ok: false, text: "প্রোভাইডার বাছাই করুন" };
  } catch (e) {
    return { ok: false, text: e instanceof Error ? e.message : "নেটওয়ার্ক সমস্যা" };
  }
}
