"use server";

import { notifySecurity } from "@/lib/customer-notify";
import { createHash, randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { refresh } from "next/cache";
import { z } from "zod";
import { unstable_update } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { peekRateLimit, rateLimit } from "@/lib/rate-limit";
import { BD_PHONE_REGEX } from "@/lib/format";
import { sendSms } from "@/lib/sms";
import { otpEmail, sendEmail } from "@/lib/email";
import { getSite } from "@/lib/catalog";
import { getIntegrations, isEmailReady, isSmsReady } from "@/lib/integrations";
import { isPhoneBlocked } from "@/lib/customers";
import { normalizePhone } from "@/validations/checkout";
import { audit, isDemoLocked, newSessionKey } from "@/lib/user-security";
import type { ActionResult } from "@/lib/action-result";

// নিজের প্রোফাইল — কাস্টমার ও স্টাফ দুজনেরই। লগইন-তথ্য বদলাতে বর্তমান পাসওয়ার্ড লাগে।

const OTP_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const DEMO_MSG = "ডেমো সাইটে ডেমো অ্যাকাউন্টের লগইন-তথ্য বদলানো বন্ধ";

const fail = (error: string, field?: string): ActionResult =>
  field ? { ok: false, error, fieldErrors: { [field]: [error] } } : { ok: false, error };

async function me() {
  const u = await getCurrentUser();
  if (!u) return null;
  const full = await prisma.user.findUnique({
    where: { id: u.id },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      phone: true,
      role: true,
      passwordHash: true,
    },
  });
  return full;
}

async function passwordOk(hash: string | null, password: string, userId: string) {
  // ১৫ মিনিটে ৫ বার ভুলের পর আটকে যায় — শুধু ভুলগুলো গোনা হয়
  const key = `pw-check:${userId}`;
  if (peekRateLimit(key) >= 5) return "LIMIT";
  const good = !!hash && !!password && (await bcrypt.compare(password, hash));
  if (!good) rateLimit(key, 5, 15 * 60 * 1000);
  return good;
}

/** নিরাপত্তার খবর — নম্বরে SMS, আর যাচাই করা ইমেইল থাকলে সেখানেও */
async function securityNotice(
  to: { id: string; phone: string | null; email?: string | null; emailVerified?: Date | null },
  text: string,
) {
  await notifySecurity(to.id, text).catch(() => 0);
  const site = await getSite();
  const full = `${text} আপনি না করে থাকলে এখনই দোকানে যোগাযোগ করুন।`;
  if (to.phone)
    await sendSms({ to: to.phone, message: `${site.name}: ${full}`, purpose: "SECURITY" }).catch(
      () => {},
    );
  if (to.email && to.emailVerified)
    await sendEmail({
      to: to.email,
      subject: `${site.name}: অ্যাকাউন্টের নিরাপত্তা`,
      text: full,
      purpose: "SECURITY",
    }).catch(() => {});
}

const emailCodeHash = (userId: string, email: string, code: string) =>
  createHash("sha256")
    .update(`${process.env.AUTH_SECRET}:email:${userId}:${email}:${code}`)
    .digest("hex");

/** নতুন বা এখনকার ইমেইলে যাচাইয়ের কোড */
async function sendEmailCode(userId: string, email: string) {
  const code = String(randomInt(100000, 1000000));
  await prisma.$transaction([
    prisma.passwordResetOtp.updateMany({
      where: { userId, purpose: "email", usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.passwordResetOtp.create({
      data: {
        userId,
        purpose: "email",
        target: email,
        codeHash: emailCodeHash(userId, email, code),
        expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000),
      },
    }),
  ]);
  const site = await getSite();
  const r = await sendEmail({
    to: email,
    subject: `${site.name}: ইমেইল যাচাইয়ের কোড ${code}`,
    ...otpEmail({
      shop: site.name,
      title: "ইমেইল যাচাইয়ের কোড",
      code,
      minutes: OTP_MINUTES,
      note: "আপনি এই অ্যাকাউন্টে ইমেইল যোগ না করে থাকলে এই ইমেইল উপেক্ষা করুন।",
    }),
    purpose: "OTP_EMAIL",
  });
  return r.ok;
}

// ───────── নাম ও ইমেইল ─────────

const profileSchema = z.object({
  name: z.string().trim().min(2, "নাম লিখুন").max(80),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .refine((v) => !v || z.email().safeParse(v).success, "সঠিক ইমেইল লিখুন"),
  currentPassword: z.string().max(100).optional().default(""),
});

export async function updateProfile(
  input: unknown,
): Promise<ActionResult<{ step: "email-code"; email: string }>> {
  const user = await me();
  if (!user) return fail("আগে লগইন করুন");
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return fail(i.message, String(i.path[0]));
  }
  const { name, email, currentPassword } = parsed.data;
  const emailChanged = (email || null) !== (user.email ?? null);

  if (emailChanged) {
    if (isDemoLocked(user)) return fail(DEMO_MSG);
    const ok = await passwordOk(user.passwordHash, currentPassword, user.id);
    if (ok === "LIMIT") return fail("অনেকবার ভুল হয়েছে — ১৫ মিনিট পরে চেষ্টা করুন");
    if (!ok) return fail("ইমেইল বদলাতে বর্তমান পাসওয়ার্ড সঠিকভাবে দিন", "currentPassword");
    if (email && (await prisma.user.findFirst({ where: { email, id: { not: user.id } } })))
      return fail("এই ইমেইল অন্য একটি অ্যাকাউন্টে আছে", "email");
  }

  // নতুন ইমেইল আর ইমেইল পাঠানো চালু থাকলে — আগে কোড, মিললে তবেই ইমেইল বসবে
  if (emailChanged && email && isEmailReady(await getIntegrations())) {
    if (!rateLimit(`email-otp:${user.id}`, 3, 60 * 60 * 1000).ok)
      return fail("অনেকবার কোড চাওয়া হয়েছে — এক ঘণ্টা পরে আবার চেষ্টা করুন");
    if (name !== user.name)
      await prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { name } });
        await audit(tx, user.id, user.id, "PROFILE", `${user.name ?? "—"} → ${name}`);
      });
    if (!(await sendEmailCode(user.id, email)))
      return fail("ইমেইল পাঠানো যায়নি — কিছুক্ষণ পরে আবার চেষ্টা করুন");
    return {
      ok: true,
      message: `${email}-এ ৬ অঙ্কের কোড পাঠানো হয়েছে — কোড দিলে ইমেইল বদলাবে`,
      data: { step: "email-code", email },
    };
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      // ইমেইল পাঠানো চালু না থাকলে যাচাই ছাড়াই বসে (যাচাই হয়নি বলে চিহ্নিত)
      data: { name, ...(emailChanged ? { email: email || null, emailVerified: null } : {}) },
    });
    if (name !== user.name)
      await audit(tx, user.id, user.id, "PROFILE", `${user.name ?? "—"} → ${name}`);
    if (emailChanged)
      await audit(tx, user.id, user.id, "EMAIL", `${user.email ?? "—"} → ${email || "—"}`);
  });
  refresh();
  return { ok: true, message: "প্রোফাইল সেভ হয়েছে" };
}

/** এখনকার ইমেইল যাচাই — কোড পাঠানো */
export async function requestEmailVerify(): Promise<ActionResult> {
  const user = await me();
  if (!user) return fail("আগে লগইন করুন");
  if (!user.email) return fail("আগে ইমেইল যোগ করুন");
  if (user.emailVerified) return { ok: true, message: "ইমেইল আগেই যাচাই করা" };
  if (!isEmailReady(await getIntegrations())) return fail("এখন ইমেইল পাঠানো চালু নেই");
  if (!rateLimit(`email-otp:${user.id}`, 3, 60 * 60 * 1000).ok)
    return fail("অনেকবার কোড চাওয়া হয়েছে — এক ঘণ্টা পরে আবার চেষ্টা করুন");
  if (!(await sendEmailCode(user.id, user.email)))
    return fail("ইমেইল পাঠানো যায়নি — কিছুক্ষণ পরে আবার চেষ্টা করুন");
  return { ok: true, message: `${user.email}-এ ৬ অঙ্কের কোড পাঠানো হয়েছে` };
}

/** ইমেইলের কোড মিলিয়ে ইমেইল বসানো/যাচাই */
export async function confirmEmailCode(input: { code: string }): Promise<ActionResult> {
  const user = await me();
  if (!user) return fail("আগে লগইন করুন");
  const code = String(input.code ?? "")
    .replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)))
    .replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return fail("৬ অঙ্কের কোড লিখুন", "code");
  if (!rateLimit(`email-verify:${user.id}`, 15, 15 * 60 * 1000).ok)
    return fail("অনেকবার ভুল হয়েছে — কিছুক্ষণ পরে চেষ্টা করুন");

  const otp = await prisma.passwordResetOtp.findFirst({
    where: { userId: user.id, purpose: "email", usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!otp?.target || otp.attempts >= MAX_ATTEMPTS) return fail("কোডের মেয়াদ শেষ — আবার কোড নিন");
  if (otp.codeHash !== emailCodeHash(user.id, otp.target, code)) {
    await prisma.passwordResetOtp.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    const left = MAX_ATTEMPTS - otp.attempts - 1;
    return fail(
      left > 0 ? `কোড মেলেনি (আর ${left} বার চেষ্টা করা যাবে)` : "কোড বাতিল — আবার কোড নিন",
      "code",
    );
  }
  const email = otp.target;
  if (await prisma.user.findFirst({ where: { email, id: { not: user.id } } }))
    return fail("এই ইমেইল এর মধ্যে অন্য একটি অ্যাকাউন্টে যোগ হয়েছে");
  const changed = email !== user.email;
  await prisma.$transaction(async (tx) => {
    await tx.passwordResetOtp.update({ where: { id: otp.id }, data: { usedAt: new Date() } });
    await tx.user.update({ where: { id: user.id }, data: { email, emailVerified: new Date() } });
    await audit(
      tx,
      user.id,
      user.id,
      "EMAIL",
      changed ? `${user.email ?? "—"} → ${email} (কোড দিয়ে যাচাই)` : `${email} যাচাই করা হলো`,
    );
  });
  // আগের যাচাই করা ইমেইল আর নম্বরে খবর
  if (changed) await securityNotice(user, `আপনার অ্যাকাউন্টের ইমেইল বদলে ${email} করা হয়েছে।`);
  refresh();
  return { ok: true, message: changed ? "ইমেইল বদলেছে ও যাচাই হয়েছে" : "ইমেইল যাচাই হয়েছে" };
}

// ───────── পাসওয়ার্ড ─────────

const passwordSchema = z
  .object({
    currentPassword: z.string().max(100),
    password: z.string().min(8, "নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষর").max(72),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "দুটি পাসওয়ার্ড মেলেনি", path: ["confirm"] });

export async function changePassword(input: unknown): Promise<ActionResult> {
  const user = await me();
  if (!user) return fail("আগে লগইন করুন");
  if (isDemoLocked(user)) return fail(DEMO_MSG);
  const parsed = passwordSchema.safeParse(input);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return fail(i.message, String(i.path[0]));
  }
  const { currentPassword, password } = parsed.data;
  const ok = await passwordOk(user.passwordHash, currentPassword, user.id);
  if (ok === "LIMIT") return fail("অনেকবার ভুল হয়েছে — ১৫ মিনিট পরে চেষ্টা করুন");
  if (!ok) return fail("বর্তমান পাসওয়ার্ড মেলেনি", "currentPassword");
  if (password === currentPassword) return fail("নতুন পাসওয়ার্ড আগেরটার থেকে আলাদা দিন", "password");

  const sk = newSessionKey();
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(password, 10),
        passwordChangedAt: new Date(),
        sessionKey: sk,
      },
    });
    await audit(tx, user.id, user.id, "PASSWORD", "নিজে বদলেছেন");
  });
  // এই ডিভাইস লগইন থাকে, বাকি সব ডিভাইস লগআউট
  await unstable_update({ user: { sk } } as never);
  await securityNotice(user, "আপনার অ্যাকাউন্টের পাসওয়ার্ড বদলানো হয়েছে।");
  // refresh() নয়: একই রিকোয়েস্টে auth() পুরনো কুকি পড়ে ইউজারকে লগআউট দেখাত
  return { ok: true, message: "পাসওয়ার্ড বদলেছে — অন্য সব ডিভাইস থেকে লগআউট হয়েছে" };
}

// ───────── মোবাইল নম্বর (নতুন নম্বরে SMS কোড) ─────────

const codeHash = (userId: string, phone: string, code: string) =>
  createHash("sha256")
    .update(`${process.env.AUTH_SECRET}:phone:${userId}:${phone}:${code}`)
    .digest("hex");

export type PhoneChangeResult =
  | { ok: true; step: "code"; phone: string; message: string }
  | { ok: true; step: "done"; message: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export async function requestPhoneChange(input: {
  phone: string;
  currentPassword: string;
}): Promise<PhoneChangeResult> {
  const user = await me();
  if (!user) return { ok: false, error: "আগে লগইন করুন" };
  if (isDemoLocked(user)) return { ok: false, error: DEMO_MSG };
  if (!isSmsReady(await getIntegrations()))
    return { ok: false, error: "এখন SMS চালু নেই — নম্বর বদলাতে দোকানে ফোন করুন" };

  const phone = normalizePhone(String(input.phone ?? ""));
  const err = (field: string, error: string): PhoneChangeResult => ({
    ok: false,
    error,
    fieldErrors: { [field]: [error] },
  });
  if (!BD_PHONE_REGEX.test(phone)) return err("phone", "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)");
  if (phone === user.phone) return err("phone", "এটাই আপনার বর্তমান নম্বর");
  const ok = await passwordOk(user.passwordHash, String(input.currentPassword ?? ""), user.id);
  if (ok === "LIMIT") return { ok: false, error: "অনেকবার ভুল হয়েছে — ১৫ মিনিট পরে চেষ্টা করুন" };
  if (!ok) return err("currentPassword", "বর্তমান পাসওয়ার্ড মেলেনি");
  if (await prisma.user.findUnique({ where: { phone } }))
    return err("phone", "এই নম্বরে অন্য একটি অ্যাকাউন্ট আছে");
  if (await isPhoneBlocked(phone)) return err("phone", "এই নম্বর ব্যবহার করা যাবে না");
  if (!rateLimit(`phone-otp:${user.id}`, 3, 60 * 60 * 1000).ok)
    return { ok: false, error: "অনেকবার কোড চাওয়া হয়েছে — এক ঘণ্টা পরে আবার চেষ্টা করুন" };

  const code = String(randomInt(100000, 1000000));
  await prisma.$transaction([
    prisma.passwordResetOtp.updateMany({
      where: { userId: user.id, purpose: "phone", usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.passwordResetOtp.create({
      data: {
        userId: user.id,
        purpose: "phone",
        target: phone,
        codeHash: codeHash(user.id, phone, code),
        expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000),
      },
    }),
  ]);
  const site = await getSite();
  await sendSms({
    to: phone,
    message: `${site.name}: মোবাইল নম্বর যাচাইয়ের কোড ${code}। ${OTP_MINUTES} মিনিট চলবে। কাউকে বলবেন না।`,
    purpose: "OTP",
  });
  return { ok: true, step: "code", phone, message: `${phone} নম্বরে ৬ অঙ্কের কোড পাঠানো হয়েছে` };
}

export async function confirmPhoneChange(input: { code: string }): Promise<PhoneChangeResult> {
  const user = await me();
  if (!user) return { ok: false, error: "আগে লগইন করুন" };
  const code = String(input.code ?? "")
    .replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)))
    .replace(/\s/g, "");
  if (!/^\d{6}$/.test(code))
    return { ok: false, error: "৬ অঙ্কের কোড লিখুন", fieldErrors: { code: ["৬ অঙ্কের কোড লিখুন"] } };

  const otp = await prisma.passwordResetOtp.findFirst({
    where: { userId: user.id, purpose: "phone", usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!otp?.target || otp.attempts >= MAX_ATTEMPTS)
    return { ok: false, error: "কোডের মেয়াদ শেষ — আবার কোড নিন" };
  if (otp.codeHash !== codeHash(user.id, otp.target, code)) {
    await prisma.passwordResetOtp.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    const left = MAX_ATTEMPTS - otp.attempts - 1;
    return {
      ok: false,
      error: left > 0 ? `কোড মেলেনি (আর ${left} বার চেষ্টা করা যাবে)` : "কোড বাতিল — আবার কোড নিন",
      fieldErrors: { code: ["কোড মেলেনি"] },
    };
  }
  const phone = otp.target;
  if (await prisma.user.findUnique({ where: { phone } }))
    return { ok: false, error: "এই নম্বরে এর মধ্যে অন্য একটি অ্যাকাউন্ট খোলা হয়েছে" };

  const sk = newSessionKey();
  await prisma.$transaction(async (tx) => {
    await tx.passwordResetOtp.update({ where: { id: otp.id }, data: { usedAt: new Date() } });
    await tx.user.update({ where: { id: user.id }, data: { phone, sessionKey: sk } });
    await audit(tx, user.id, user.id, "PHONE", `${user.phone ?? "—"} → ${phone}`);
  });
  await unstable_update({ user: { sk, phone } } as never);
  await securityNotice(user, `আপনার অ্যাকাউন্টের মোবাইল নম্বর বদলে ${phone} করা হয়েছে।`);
  // refresh() নয় — কারণ ওপরে changePassword-এ লেখা
  return { ok: true, step: "done", message: "মোবাইল নম্বর বদলেছে — এখন থেকে নতুন নম্বরে লগইন করবেন" };
}
