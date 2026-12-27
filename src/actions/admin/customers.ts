"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { BD_PHONE_REGEX } from "@/lib/format";
import type { ActionResult } from "@/lib/action-result";

const phoneSchema = z.string().regex(BD_PHONE_REGEX);

async function allowed() {
  const user = await getCurrentUser();
  return user && can(user.role, "customers:view") && can(user.role, "orders:update") ? user : null;
}

export async function blockPhone(phone: string, reason: string): Promise<ActionResult> {
  const user = await allowed();
  if (!user || !phoneSchema.safeParse(phone).success) return { ok: false, error: "অনুমতি নেই" };
  const r = reason.trim().slice(0, 300) || null;
  await prisma.blockedPhone.upsert({
    where: { phone },
    create: { phone, reason: r, createdById: user.id },
    update: { reason: r },
  });
  refresh();
  return { ok: true, message: "নম্বরটি ব্লক হয়েছে — ওয়েবসাইট থেকে আর অর্ডার দিতে পারবে না" };
}

export async function unblockPhone(phone: string): Promise<ActionResult> {
  const user = await allowed();
  if (!user || !phoneSchema.safeParse(phone).success) return { ok: false, error: "অনুমতি নেই" };
  await prisma.blockedPhone.deleteMany({ where: { phone } });
  refresh();
  return { ok: true, message: "ব্লক তুলে দেওয়া হয়েছে" };
}
