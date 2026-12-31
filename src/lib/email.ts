import { DEMO_SEND_NOTE, isDemo } from "@/lib/demo";
import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";
import { getIntegrations, isEmailReady, type Integrations } from "@/lib/integrations";

// ইমেইল পাঠানো — SMTP সেট না থাকলে শুধু খাতায় লেখা (ডেমো ও টেস্টে কিছু যায় না)।

export type EmailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  purpose: string;
};

function transport(cfg: Integrations["email"]) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.password } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  });
}

const fromHeader = (cfg: Integrations["email"]) =>
  cfg.fromName ? `"${cfg.fromName.replace(/["\r\n]/g, "")}" <${cfg.fromEmail}>` : cfg.fromEmail;

/** কখনো exception ছোড়ে না — ফলাফল আর খাতা */
export async function sendEmail(m: EmailInput): Promise<{ ok: boolean; response: string }> {
  const i = await getIntegrations();
  let status: "SENT" | "FAILED" | "LOGGED" = "LOGGED";
  let response = isDemo() ? DEMO_SEND_NOTE : "SMTP সেট করা নেই — শুধু খাতায় লেখা";
  if (!isDemo() && isEmailReady(i)) {
    try {
      const info = await transport(i.email).sendMail({
        from: fromHeader(i.email),
        to: m.to,
        subject: m.subject,
        text: m.text,
        html: m.html,
      });
      status = "SENT";
      response = String(info.response ?? info.messageId ?? "").slice(0, 300);
    } catch (e) {
      status = "FAILED";
      response = (e instanceof Error ? e.message : "পাঠানো যায়নি").slice(0, 300);
      console.error("[email]", response);
    }
  }
  await prisma.emailLog
    .create({
      data: {
        to: m.to,
        // কোড খাতায় নয় — বিষয়ে থাকলে ঢেকে রাখা
        subject: m.subject.replace(/\b\d{6}\b/g, "******").slice(0, 200),
        purpose: m.purpose,
        status,
        response,
      },
    })
    .catch(() => {});
  return { ok: status !== "FAILED", response };
}

/** "কানেকশন পরীক্ষা" — সার্ভারে ঢুকে লগইন হয় কিনা */
export async function verifySmtp(
  cfg: Integrations["email"],
): Promise<{ ok: boolean; text: string }> {
  try {
    await transport(cfg).verify();
    return { ok: true, text: `SMTP সংযোগ ঠিক আছে (${cfg.host}:${cfg.port})` };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    return {
      ok: false,
      text: /auth|535|login/i.test(msg)
        ? "ইউজারনেম বা পাসওয়ার্ড মেলেনি"
        : /ENOTFOUND|EAI_AGAIN/.test(msg)
          ? "SMTP সার্ভারের নাম পাওয়া যায়নি"
          : /timeout|ETIMEDOUT|ECONNREFUSED/i.test(msg)
            ? "সার্ভারে সংযোগ হয়নি — পোর্ট (465/587) দেখুন"
            : `সংযোগ হয়নি: ${msg.slice(0, 120)}`,
    };
  }
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** OTP ইমেইলের সাধারণ চেহারা — সাদা পাতায় বড় কোড */
export function otpEmail(opts: {
  shop: string;
  title: string;
  code: string;
  minutes: number;
  note: string;
}) {
  const text = `${opts.title}\n\nআপনার কোড: ${opts.code}\n\n${opts.minutes} মিনিট চলবে। কাউকে বলবেন না — ${opts.shop} কখনো কোড চায় না।\n\n${opts.note}`;
  const html = `<!doctype html><html lang="bn"><body style="margin:0;background:#f4f4f5;font-family:'Noto Sans Bengali','Hind Siliguri',system-ui,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" style="max-width:440px;background:#fff;border-radius:12px;padding:28px" cellpadding="0" cellspacing="0">
<tr><td style="font-size:15px;color:#52525b">${esc(opts.shop)}</td></tr>
<tr><td style="padding-top:8px;font-size:20px;font-weight:600;color:#18181b">${esc(opts.title)}</td></tr>
<tr><td style="padding:24px 0"><div style="font-size:34px;letter-spacing:8px;font-weight:700;color:#18181b;background:#f4f4f5;border-radius:10px;padding:14px;text-align:center">${esc(opts.code)}</div></td></tr>
<tr><td style="font-size:14px;color:#3f3f46;line-height:1.6">${opts.minutes} মিনিট চলবে। কাউকে বলবেন না — ${esc(opts.shop)} কখনো ফোনে বা মেসেজে কোড চায় না।</td></tr>
<tr><td style="padding-top:16px;font-size:13px;color:#71717a;line-height:1.6">${esc(opts.note)}</td></tr>
</table></td></tr></table></body></html>`;
  return { text, html };
}
