"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { prisma } from "@/lib/prisma";
import { safeCallbackUrl } from "@/lib/safe-redirect";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { loginSchema, registerSchema } from "@/validations/auth";

export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
};

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = {
    identifier: String(formData.get("identifier") ?? ""),
    password: String(formData.get("password") ?? ""),
  };
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values: { identifier: raw.identifier },
    };
  }

  // একই জায়গা থেকে অনেক অ্যাকাউন্টে চেষ্টা (প্রতি অ্যাকাউন্টে ৫ বারের সীমা auth.ts-এ)
  if (!rateLimit(`login-ip:${await clientIp()}`, 30, 15 * 60 * 1000).ok)
    return {
      error: "অনেকবার চেষ্টা হয়েছে — ১৫ মিনিট পর আবার চেষ্টা করুন।",
      values: { identifier: raw.identifier },
    };

  try {
    await signIn("credentials", {
      ...parsed.data,
      redirectTo: safeCallbackUrl(formData.get("callbackUrl")),
    });
    return {};
  } catch (error) {
    if (error instanceof AuthError) {
      return {
        error: "ইমেইল/মোবাইল বা পাসওয়ার্ড সঠিক নয়। বারবার ভুল হলে ১৫ মিনিট পর চেষ্টা করুন।",
        values: { identifier: raw.identifier },
      };
    }
    throw error; // সফল লগইনের redirect এখান দিয়েই যায়
  }
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = {
    name: String(formData.get("name") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  };
  const values = { name: raw.name, phone: raw.phone, email: raw.email };

  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }
  if (!rateLimit(`register:${await clientIp()}`, 5, 60 * 60 * 1000).ok)
    return { error: "এখান থেকে অনেকগুলো অ্যাকাউন্ট খোলা হয়েছে — এক ঘণ্টা পরে চেষ্টা করুন।", values };
  const { name, phone, password } = parsed.data;
  const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;

  const existing = await prisma.user.findFirst({
    where: { OR: [{ phone }, ...(email ? [{ email }] : [])] },
    select: { phone: true, email: true },
  });
  if (existing) {
    return {
      fieldErrors:
        existing.phone === phone
          ? { phone: ["এই মোবাইল নম্বরে আগেই অ্যাকাউন্ট আছে"] }
          : { email: ["এই ইমেইলে আগেই অ্যাকাউন্ট আছে"] },
      values,
    };
  }

  await prisma.user.create({
    data: {
      name,
      phone,
      email,
      role: "CUSTOMER", // রেজিস্ট্রেশনে সবসময় কাস্টমার — স্টাফ শুধু অ্যাডমিন তৈরি করবে
      passwordHash: await bcrypt.hash(password, 10),
    },
  });

  await signIn("credentials", {
    identifier: phone,
    password,
    redirectTo: safeCallbackUrl(formData.get("callbackUrl")),
  });
  return {};
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}
