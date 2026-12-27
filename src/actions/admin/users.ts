"use server";

import bcrypt from "bcryptjs";
import { refresh } from "next/cache";
import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can, isStaff } from "@/lib/permissions";
import { BD_PHONE_REGEX } from "@/lib/format";
import { sendSms } from "@/lib/sms";
import { getSite } from "@/lib/catalog";
import { isPhoneBlocked } from "@/lib/customers";
import { normalizePhone } from "@/validations/checkout";
import {
  audit,
  isDemoLocked,
  isLastActiveAdmin,
  newSessionKey,
  ROLE_LABEL,
} from "@/lib/user-security";
import { validationError, type ActionResult } from "@/lib/action-result";

// অ্যাডমিনের ইউজার নিয়ন্ত্রণ। নিয়ম:
// - নিজের অ্যাকাউন্ট এখানে নয় (/admin/profile) — নিজের রোল/লগইন নিজে বন্ধ করা যায় না
// - ম্যানেজার শুধু কাস্টমারের নাম বদল আর লগইন বন্ধ/চালু; বাকি সব অ্যাডমিন
// - শেষ সক্রিয় অ্যাডমিনকে বন্ধ, ডাউনগ্রেড বা মোছা যায় না
// - প্রতিটি কাজ UserAudit-এ লেখা হয়

const ROLES = z.enum(["CUSTOMER", "STAFF", "MANAGER", "ADMIN"]);
const password = z.string().min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষর").max(72);
const phoneField = z
  .string()
  .transform(normalizePhone)
  .pipe(z.string().regex(BD_PHONE_REGEX, "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)"));
const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(120)
  .optional()
  .default("")
  .refine((v) => !v || z.email().safeParse(v).success, "সঠিক ইমেইল লিখুন");

type Actor = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
type Kind = "name" | "block" | "manage";

async function actor() {
  const u = await getCurrentUser();
  return u && can(u.role, "users:view") ? u : null;
}

/** এই কাজটা এই ইউজারের ওপর করা যাবে কিনা — না গেলে কারণ */
async function check(me: Actor, id: string, kind: Kind) {
  if (id === me.id) return { error: "নিজের অ্যাকাউন্ট “আমার প্রোফাইল” থেকে বদলান" } as const;
  const target = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isBlocked: true,
      anonymizedAt: true,
    },
  });
  if (!target) return { error: "ইউজার পাওয়া যায়নি" } as const;
  if (target.anonymizedAt)
    return { error: "এই অ্যাকাউন্টের তথ্য মোছা হয়েছে — আর বদলানো যায় না" } as const;
  const admin = can(me.role, "users:manage");
  if (!admin) {
    // ম্যানেজার শুধু কাস্টমারের নাম আর লগইন বন্ধ/চালু
    if (target.role !== "CUSTOMER" || kind === "manage")
      return { error: "এই কাজ শুধু অ্যাডমিন করতে পারেন" } as const;
  }
  return { target } as const;
}

const ok = (message: string): ActionResult => {
  refresh();
  return { ok: true, message };
};
const no = (error: string): ActionResult => ({ ok: false, error });

// ───────── নতুন ইউজার ─────────

const createSchema = z.object({
  name: z.string().trim().min(2, "নাম লিখুন").max(80),
  phone: phoneField,
  email: emailField,
  role: ROLES,
  password,
});

export async function createUser(input: unknown): Promise<ActionResult> {
  const me = await actor();
  if (!me || !can(me.role, "users:manage")) return no("অনুমতি নেই");
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const { name, phone, email, role } = parsed.data;
  if (process.env.DEMO_MODE === "true" && role === "ADMIN")
    return no("ডেমো সাইটে নতুন অ্যাডমিন বানানো বন্ধ");

  const existing = await prisma.user.findFirst({
    where: { OR: [{ phone }, ...(email ? [{ email }] : [])] },
    select: { id: true, role: true },
  });
  if (existing && (existing.role !== "CUSTOMER" || role === "CUSTOMER"))
    return no("এই নম্বর/ইমেইলে আগেই একটি অ্যাকাউন্ট আছে — তালিকা থেকে খুঁজে নিন");

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  await prisma.$transaction(async (tx) => {
    if (existing) {
      // কাস্টমার অ্যাকাউন্টকেই স্টাফ করা — অর্ডারের ইতিহাস থাকে
      await tx.user.update({
        where: { id: existing.id },
        data: { role, passwordHash, isBlocked: false, name, sessionKey: newSessionKey() },
      });
      await audit(
        tx,
        existing.id,
        me.id,
        "ROLE",
        `কাস্টমার → ${ROLE_LABEL[role]} (নতুন পাসওয়ার্ড সহ)`,
      );
    } else {
      const u = await tx.user.create({
        data: {
          name,
          phone,
          email: email || null,
          role,
          passwordHash,
          passwordChangedAt: new Date(),
        },
      });
      await audit(tx, u.id, me.id, "CREATE", ROLE_LABEL[role]);
    }
  });
  return ok(
    existing
      ? "আগের কাস্টমার অ্যাকাউন্টটি এই রোলে বদলানো হয়েছে"
      : "ইউজার যোগ হয়েছে — মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে লগইন করবেন",
  );
}

// ───────── নাম, মোবাইল, ইমেইল ─────────

const infoSchema = z.object({
  name: z.string().trim().min(2, "নাম লিখুন").max(80),
  phone: phoneField,
  email: emailField,
});

export async function updateUserInfo(id: string, input: unknown): Promise<ActionResult> {
  const me = await actor();
  if (!me) return no("অনুমতি নেই");
  const parsed = infoSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const { name, phone, email } = parsed.data;
  const c = await check(me, id, "name");
  if ("error" in c) return no(c.error!);
  const t = c.target;
  const phoneChanged = phone !== (t.phone ?? "");
  const emailChanged = (email || null) !== (t.email ?? null);
  if ((phoneChanged || emailChanged) && !can(me.role, "users:manage"))
    return no("মোবাইল/ইমেইল বদলাতে পারেন শুধু অ্যাডমিন");
  if ((phoneChanged || emailChanged) && isDemoLocked(t))
    return no("ডেমো সাইটে ডেমো অ্যাকাউন্টের লগইন-তথ্য বদলানো বন্ধ");
  if (phoneChanged) {
    if (await prisma.user.findFirst({ where: { phone, id: { not: id } } }))
      return {
        ok: false,
        error: "এই নম্বরে অন্য একটি অ্যাকাউন্ট আছে",
        fieldErrors: { phone: ["এই নম্বরে অন্য একটি অ্যাকাউন্ট আছে"] },
      };
    if (await isPhoneBlocked(phone)) return no("এই নম্বর ব্লক তালিকায় আছে");
  }
  if (emailChanged && email && (await prisma.user.findFirst({ where: { email, id: { not: id } } })))
    return {
      ok: false,
      error: "এই ইমেইল অন্য একটি অ্যাকাউন্টে আছে",
      fieldErrors: { email: ["এই ইমেইল অন্য একটি অ্যাকাউন্টে আছে"] },
    };

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: {
        name,
        ...(phoneChanged ? { phone } : {}),
        ...(emailChanged ? { email: email || null } : {}),
        // লগইনের পরিচয় বদলালে পুরনো লগইন বাতিল
        ...(phoneChanged || emailChanged ? { sessionKey: newSessionKey() } : {}),
      },
    });
    if (name !== t.name) await audit(tx, id, me.id, "PROFILE", `${t.name ?? "—"} → ${name}`);
    if (phoneChanged) await audit(tx, id, me.id, "PHONE", `${t.phone ?? "—"} → ${phone}`);
    if (emailChanged) await audit(tx, id, me.id, "EMAIL", `${t.email ?? "—"} → ${email || "—"}`);
  });
  return ok(phoneChanged ? "তথ্য সেভ হয়েছে — নতুন নম্বরে আবার লগইন করতে হবে" : "তথ্য সেভ হয়েছে");
}

// ───────── রোল ─────────

export async function changeUserRole(id: string, role: string): Promise<ActionResult> {
  const me = await actor();
  if (!me) return no("অনুমতি নেই");
  const r = ROLES.safeParse(role);
  if (!r.success) return no("ভুল রোল");
  const c = await check(me, id, "manage");
  if ("error" in c) return no(c.error!);
  const t = c.target;
  if (t.role === r.data) return ok("রোল আগের মতোই আছে");
  if (isDemoLocked(t) || (process.env.DEMO_MODE === "true" && r.data === "ADMIN"))
    return no("ডেমো সাইটে এই রোল বদলানো বন্ধ");
  if (t.role === "ADMIN" && (await isLastActiveAdmin(prisma, id)))
    return no("এটাই শেষ সক্রিয় অ্যাডমিন — আগে অন্য কাউকে অ্যাডমিন করুন");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { role: r.data as Role } });
    await audit(tx, id, me.id, "ROLE", `${ROLE_LABEL[t.role]} → ${ROLE_LABEL[r.data as Role]}`);
  });
  return ok(`রোল বদলেছে: ${ROLE_LABEL[r.data as Role]}`);
}

// ───────── পাসওয়ার্ড রিসেট ─────────

export async function resetUserPassword(
  id: string,
  newPassword: string,
  sendBySms: boolean,
): Promise<ActionResult> {
  const me = await actor();
  if (!me) return no("অনুমতি নেই");
  const p = password.safeParse(newPassword);
  if (!p.success) return no(p.error.issues[0]?.message ?? "ভুল পাসওয়ার্ড");
  const c = await check(me, id, "manage");
  if ("error" in c) return no(c.error!);
  if (isDemoLocked(c.target)) return no("ডেমো সাইটে ডেমো অ্যাকাউন্টের পাসওয়ার্ড বদলানো বন্ধ");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: {
        passwordHash: await bcrypt.hash(p.data, 10),
        passwordChangedAt: new Date(),
        sessionKey: newSessionKey(),
      },
    });
    await audit(
      tx,
      id,
      me.id,
      "PASSWORD_RESET",
      sendBySms ? "নতুন পাসওয়ার্ড SMS-এ পাঠানো" : undefined,
    );
  });
  if (sendBySms && c.target.phone) {
    const site = await getSite();
    await sendSms({
      to: c.target.phone,
      message: `${site.name}: আপনার নতুন পাসওয়ার্ড ${p.data} — লগইন করে প্রোফাইল থেকে বদলে নিন।`,
      purpose: "SECURITY",
    }).catch(() => {});
  }
  return ok("নতুন পাসওয়ার্ড সেট হয়েছে — আগের সব লগইন বাতিল");
}

// ───────── লগইন বন্ধ/চালু, সব ডিভাইস থেকে লগআউট ─────────

export async function setUserActive(id: string, active: boolean): Promise<ActionResult> {
  const me = await actor();
  if (!me) return no("অনুমতি নেই");
  const c = await check(me, id, "block");
  if ("error" in c) return no(c.error!);
  const t = c.target;
  if (!active && isDemoLocked(t)) return no("ডেমো সাইটে ডেমো অ্যাকাউন্ট বন্ধ করা যায় না");
  if (!active && t.role === "ADMIN" && (await isLastActiveAdmin(prisma, id)))
    return no("এটাই শেষ সক্রিয় অ্যাডমিন — বন্ধ করা যাবে না");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: { isBlocked: !active, ...(active ? {} : { sessionKey: newSessionKey() }) },
    });
    await audit(tx, id, me.id, active ? "UNBLOCK" : "BLOCK");
  });
  return ok(active ? "লগইন চালু হয়েছে" : "লগইন বন্ধ — সাথে সাথে লগআউট হয়েছে");
}

export async function logoutEverywhere(id: string): Promise<ActionResult> {
  const me = await actor();
  if (!me) return no("অনুমতি নেই");
  const c = await check(me, id, "manage");
  if ("error" in c) return no(c.error!);
  if (isDemoLocked(c.target)) return no("ডেমো সাইটে বন্ধ");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { sessionKey: newSessionKey() } });
    await audit(tx, id, me.id, "LOGOUT_ALL");
  });
  return ok("সব ডিভাইস থেকে লগআউট করা হয়েছে");
}

// ───────── বন্ধ ও তথ্য মুছুন ─────────

/** অ্যাকাউন্ট মোছা নয় — অর্ডারের হিসাব থাকে; ব্যক্তিগত তথ্য মুছে লগইন চিরতরে বন্ধ */
export async function anonymizeUser(id: string, confirmPhone: string): Promise<ActionResult> {
  const me = await actor();
  if (!me) return no("অনুমতি নেই");
  const c = await check(me, id, "manage");
  if ("error" in c) return no(c.error!);
  const t = c.target;
  if (isDemoLocked(t)) return no("ডেমো সাইটে বন্ধ");
  if (isStaff(t.role)) return no("আগে রোল বদলে কাস্টমার করুন, তারপর তথ্য মুছুন");
  if (normalizePhone(confirmPhone) !== (t.phone ?? ""))
    return no("নিশ্চিত করতে ইউজারের মোবাইল নম্বর হুবহু লিখুন");
  await prisma.$transaction(async (tx) => {
    await tx.address.deleteMany({ where: { userId: id } });
    await tx.wishlistItem.deleteMany({ where: { userId: id } });
    await tx.user.update({
      where: { id },
      data: {
        name: "মুছে ফেলা অ্যাকাউন্ট",
        email: null,
        phone: null,
        image: null,
        passwordHash: null,
        isBlocked: true,
        sessionKey: newSessionKey(),
        anonymizedAt: new Date(),
      },
    });
    await audit(tx, id, me.id, "ANONYMIZE");
  });
  return ok("অ্যাকাউন্ট বন্ধ ও ব্যক্তিগত তথ্য মোছা হয়েছে");
}
