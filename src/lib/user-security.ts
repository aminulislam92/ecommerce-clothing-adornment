import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

// ইউজার নিয়ন্ত্রণের সব নিয়ম এক জায়গায় — নিজের প্রোফাইল ও অ্যাডমিনের ইউজার পেজ দুটোই এগুলো মানে

type Tx = Prisma.TransactionClient | typeof prisma;

/** নতুন লগইন-কী — আগের সব লগইন বাতিল */
export const newSessionKey = () => randomBytes(18).toString("base64url");

export const AUDIT_LABEL: Record<string, string> = {
  CREATE: "অ্যাকাউন্ট তৈরি",
  PROFILE: "নাম বদল",
  EMAIL: "ইমেইল বদল",
  PHONE: "মোবাইল বদল",
  PASSWORD: "পাসওয়ার্ড বদল",
  PASSWORD_RESET: "পাসওয়ার্ড রিসেট",
  ROLE: "রোল বদল",
  BLOCK: "লগইন বন্ধ",
  UNBLOCK: "লগইন চালু",
  LOGOUT_ALL: "সব ডিভাইস থেকে লগআউট",
  ANONYMIZE: "বন্ধ ও তথ্য মোছা",
};

export async function audit(
  db: Tx,
  userId: string,
  actorId: string | null,
  action: keyof typeof AUDIT_LABEL,
  detail?: string,
) {
  await db.userAudit.create({ data: { userId, actorId, action, detail: detail ?? null } });
}

/** ডেমো সাইটে ডেমো অ্যাকাউন্টের লগইন-তথ্য বদলানো বন্ধ — ভিজিটররা যেন লগইন নষ্ট না করেন */
export function isDemoLocked(user: { email: string | null; role: Role }) {
  if (process.env.DEMO_MODE !== "true") return false;
  return user.role !== "CUSTOMER" || !!user.email?.endsWith("@demo.com");
}

/** অন্তত একজন সক্রিয় অ্যাডমিন থাকতেই হবে */
export async function isLastActiveAdmin(db: Tx, userId: string) {
  const others = await db.user.count({
    where: { role: "ADMIN", isBlocked: false, id: { not: userId } },
  });
  return others === 0;
}

export const ROLE_LABEL: Record<Role, string> = {
  CUSTOMER: "কাস্টমার",
  STAFF: "স্টাফ",
  MANAGER: "ম্যানেজার",
  ADMIN: "অ্যাডমিন",
};
