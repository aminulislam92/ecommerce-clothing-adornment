"use server";

import { createHash, randomInt } from "node:crypto";
import { headers } from "next/headers";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { BD_PHONE_REGEX } from "@/lib/format";
import { sendSms } from "@/lib/sms";
import { otpEmail, sendEmail } from "@/lib/email";
import { getSite } from "@/lib/catalog";
import { normalizePhone } from "@/validations/checkout";
import { newSessionKey } from "@/lib/user-security";

const OTP_MINUTES = 10;
const MAX_ATTEMPTS = 5;

const hashCode = (userId: string, code: string) =>
  createHash("sha256").update(`${process.env.AUTH_SECRET}:${userId}:${code}`).digest("hex");

async function ip() {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

export type ResetState = {
  step: "phone" | "code" | "done";
  phone?: string; // যা লিখেছেন — মোবাইল নম্বর বা ইমেইল
  via?: "sms" | "email";
  error?: string;
  info?: string;
};

/** মোবাইল নম্বর নাকি ইমেইল */
function parseIdentifier(raw: string): { via: "sms" | "email"; value: string } | null {
  const v = raw.trim();
  if (v.includes("@")) {
    const email = v.toLowerCase();
    return z.email().max(120).safeParse(email).success ? { via: "email", value: email } : null;
  }
  const phone = normalizePhone(v);
  return BD_PHONE_REGEX.test(phone) ? { via: "sms", value: phone } : null;
}

const findUser = (id: { via: "sms" | "email"; value: string }) =>
  prisma.user.findFirst({
    where: id.via === "email" ? { email: id.value } : { phone: id.value },
    select: { id: true, isBlocked: true, email: true },
  });

/** ধাপ ১: মোবাইলে SMS বা ইমেইলে ৬ অঙ্কের কোড — অ্যাকাউন্ট আছে কিনা বলা হয় না */
export async function requestResetCode(_prev: ResetState, fd: FormData): Promise<ResetState> {
  const raw = String(fd.get("phone") ?? "");
  const id = parseIdentifier(raw);
  if (!id)
    return {
      step: "phone",
      phone: raw.trim().slice(0, 120),
      error: "সঠিক মোবাইল নম্বর (01XXXXXXXXX) বা ইমেইল দিন",
    };
  const phone = id.value;
  if (
    !rateLimit(`otp-ip:${await ip()}`, 5, 60 * 60 * 1000).ok ||
    !rateLimit(`otp-${id.via}:${phone}`, 3, 60 * 60 * 1000).ok
  )
    return { step: "phone", phone, error: "অনেকবার চেষ্টা হয়েছে — এক ঘণ্টা পরে আবার দিন" };

  const user = await findUser(id);
  if (user && !user.isBlocked) {
    const code = String(randomInt(100000, 1000000));
    await prisma.$transaction([
      // আগের কোড বাতিল
      prisma.passwordResetOtp.updateMany({
        where: { userId: user.id, usedAt: null, purpose: "reset" },
        data: { usedAt: new Date() },
      }),
      prisma.passwordResetOtp.create({
        data: {
          userId: user.id,
          // কোন পথে গেল — কোড মেলানোর সময় একই পথ দেখা হয়
          target: id.via === "email" ? `email:${phone}` : null,
          codeHash: hashCode(user.id, code),
          expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000),
        },
      }),
    ]);
    const site = await getSite();
    if (id.via === "email")
      await sendEmail({
        to: phone,
        subject: `${site.name}: পাসওয়ার্ড বদলের কোড ${code}`,
        ...otpEmail({
          shop: site.name,
          title: "পাসওয়ার্ড বদলের কোড",
          code,
          minutes: OTP_MINUTES,
          note: "আপনি পাসওয়ার্ড বদলাতে না চাইলে এই ইমেইল উপেক্ষা করুন — আপনার পাসওয়ার্ড বদলাবে না।",
        }),
        purpose: "OTP_RESET",
      });
    else
      await sendSms({
        to: phone,
        message: `${site.name}: পাসওয়ার্ড বদলের কোড ${code}। ${OTP_MINUTES} মিনিট চলবে। কাউকে বলবেন না।`,
        purpose: "OTP",
      });
  }
  return {
    step: "code",
    phone,
    via: id.via,
    info:
      id.via === "email"
        ? "এই ইমেইলে অ্যাকাউন্ট থাকলে একটি ৬ অঙ্কের কোড গেছে। ইনবক্সে না পেলে স্প্যাম দেখুন।"
        : "এই নম্বরে অ্যাকাউন্ট থাকলে একটি ৬ অঙ্কের কোড SMS-এ গেছে।",
  };
}

const resetSchema = z
  .object({
    code: z.string().regex(/^\d{6}$/, "৬ অঙ্কের কোড লিখুন"),
    password: z.string().min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে").max(100),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "দুটি পাসওয়ার্ড মেলেনি", path: ["confirm"] });

/** ধাপ ২: কোড মিলিয়ে নতুন পাসওয়ার্ড */
export async function resetWithCode(_prev: ResetState, fd: FormData): Promise<ResetState> {
  const toAscii = (v: string) =>
    v.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/\s/g, "");
  const id = parseIdentifier(String(fd.get("phone") ?? ""));
  const parsed = resetSchema.safeParse({
    code: toAscii(String(fd.get("code") ?? "")),
    password: String(fd.get("password") ?? ""),
    confirm: String(fd.get("confirm") ?? ""),
  });
  const phone = String(fd.get("phone") ?? "").slice(0, 120);
  const via = id?.via;
  if (!id) return { step: "phone", phone, error: "সঠিক মোবাইল নম্বর বা ইমেইল দিন" };
  if (!parsed.success) return { step: "code", phone, via, error: parsed.error.issues[0].message };
  if (!rateLimit(`otp-verify:${await ip()}`, 15, 15 * 60 * 1000).ok)
    return { step: "code", phone, via, error: "অনেকবার ভুল হয়েছে — কিছুক্ষণ পরে চেষ্টা করুন" };

  const invalid: ResetState = {
    step: "code",
    phone,
    via,
    error: "কোড ভুল বা মেয়াদ শেষ — আবার কোড নিন",
  };
  const user = await findUser(id);
  if (!user || user.isBlocked) return invalid;
  const otp = await prisma.passwordResetOtp.findFirst({
    where: {
      userId: user.id,
      purpose: "reset",
      // ইমেইলের কোড ইমেইল দিয়ে, SMS-এর কোড নম্বর দিয়ে
      target: id.via === "email" ? `email:${id.value}` : null,
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });
  if (!otp || otp.attempts >= MAX_ATTEMPTS) return invalid;
  if (otp.codeHash !== hashCode(user.id, parsed.data.code)) {
    await prisma.passwordResetOtp.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    return {
      step: "code",
      phone,
      via,
      error: `কোড মেলেনি (আর ${MAX_ATTEMPTS - otp.attempts - 1} বার চেষ্টা করা যাবে)`,
    };
  }
  await prisma.$transaction([
    prisma.passwordResetOtp.update({ where: { id: otp.id }, data: { usedAt: new Date() } }),
    prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(parsed.data.password, 10),
        passwordChangedAt: new Date(),
        // ফোন হারিয়ে রিসেট করলে অন্য ডিভাইসের লগইনও বাতিল
        sessionKey: newSessionKey(),
      },
    }),
    prisma.userAudit.create({
      data: {
        userId: user.id,
        action: "PASSWORD_RESET",
        detail: id.via === "email" ? "ইমেইল কোড দিয়ে" : "SMS কোড দিয়ে",
      },
    }),
  ]);
  return { step: "done" };
}
