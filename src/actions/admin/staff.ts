"use server";

import bcrypt from "bcryptjs";
import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { BD_PHONE_REGEX } from "@/lib/format";
import { validationError, type ActionResult } from "@/lib/action-result";

const STAFF_ROLE = z.enum(["STAFF", "MANAGER", "ADMIN"]);
const password = z.string().min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষর").max(72);

const createSchema = z.object({
  name: z.string().trim().min(2, "নাম লিখুন").max(80),
  phone: z.string().trim().regex(BD_PHONE_REGEX, "সঠিক মোবাইল নম্বর লিখুন (01XXXXXXXXX)"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .optional()
    .default("")
    .refine((v) => !v || z.email().safeParse(v).success, "সঠিক ইমেইল লিখুন"),
  role: STAFF_ROLE,
  password,
});

async function admin() {
  const user = await getCurrentUser();
  return user && can(user.role, "staff:manage") ? user : null;
}

/** ডেমো সাইটে অ্যাডমিন অ্যাকাউন্টে হাত দেওয়া যাবে না — ভিজিটররা যেন লগইন নষ্ট না করেন */
const demoLocked = (role: string) => process.env.DEMO_MODE === "true" && role === "ADMIN";

export async function createStaff(input: unknown): Promise<ActionResult> {
  const me = await admin();
  if (!me) return { ok: false, error: "অনুমতি নেই" };
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const { name, phone, email, role } = parsed.data;
  if (demoLocked(role)) return { ok: false, error: "ডেমো সাইটে নতুন অ্যাডমিন বানানো বন্ধ" };

  const existing = await prisma.user.findFirst({
    where: { OR: [{ phone }, ...(email ? [{ email }] : [])] },
    select: { id: true, role: true },
  });
  if (existing && existing.role !== "CUSTOMER")
    return { ok: false, error: "এই নম্বর/ইমেইলে আগেই স্টাফ অ্যাকাউন্ট আছে" };

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  if (existing) {
    // কাস্টমার অ্যাকাউন্ট থাকলে সেটাকেই স্টাফ বানানো হয় — অর্ডারের ইতিহাস হারায় না
    await prisma.user.update({
      where: { id: existing.id },
      data: { role, passwordHash, isBlocked: false, name },
    });
  } else {
    await prisma.user.create({
      data: { name, phone, email: email || null, role, passwordHash },
    });
  }
  refresh();
  return {
    ok: true,
    message: existing
      ? "আগের কাস্টমার অ্যাকাউন্টটি স্টাফ করা হয়েছে"
      : "স্টাফ যোগ হয়েছে — মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে লগইন করবেন",
  };
}

/** বদলানো যাবে না হলে কারণ, যাবে হলে null */
async function target(meId: string, id: string) {
  if (id === meId) return "নিজের অ্যাকাউন্ট এখান থেকে বদলানো যাবে না";
  const u = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
  if (!u || u.role === "CUSTOMER") return "স্টাফ পাওয়া যায়নি";
  if (demoLocked(u.role)) return "ডেমো সাইটে অ্যাডমিন অ্যাকাউন্ট বদলানো বন্ধ";
  return null;
}

export async function changeStaffRole(id: string, role: string): Promise<ActionResult> {
  const me = await admin();
  if (!me) return { ok: false, error: "অনুমতি নেই" };
  const r = STAFF_ROLE.safeParse(role);
  if (!r.success) return { ok: false, error: "ভুল রোল" };
  const t = await target(me.id, id);
  if (t) return { ok: false, error: t };
  if (demoLocked(r.data)) return { ok: false, error: "ডেমো সাইটে অ্যাডমিন বানানো বন্ধ" };
  await prisma.user.update({ where: { id }, data: { role: r.data } });
  refresh();
  return { ok: true, message: "রোল বদলেছে" };
}

/** নিষ্ক্রিয় করলে সাথে সাথে লগআউট — dal.ts প্রতিবার DB থেকে isBlocked দেখে */
export async function setStaffActive(id: string, active: boolean): Promise<ActionResult> {
  const me = await admin();
  if (!me) return { ok: false, error: "অনুমতি নেই" };
  const t = await target(me.id, id);
  if (t) return { ok: false, error: t };
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { isBlocked: !active } }),
    ...(active ? [] : [prisma.session.deleteMany({ where: { userId: id } })]),
  ]);
  refresh();
  return { ok: true, message: active ? "অ্যাকাউন্ট চালু হয়েছে" : "অ্যাকাউন্ট বন্ধ করা হয়েছে" };
}

export async function resetStaffPassword(id: string, newPassword: string): Promise<ActionResult> {
  const me = await admin();
  if (!me) return { ok: false, error: "অনুমতি নেই" };
  const p = password.safeParse(newPassword);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "ভুল পাসওয়ার্ড" };
  const t = await target(me.id, id);
  if (t) return { ok: false, error: t };
  await prisma.user.update({
    where: { id },
    data: { passwordHash: await bcrypt.hash(p.data, 10) },
  });
  refresh();
  return { ok: true, message: "নতুন পাসওয়ার্ড সেট হয়েছে — স্টাফকে জানিয়ে দিন" };
}
