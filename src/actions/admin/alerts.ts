"use server";

import { DEMO_SAVE_MSG, isDemoAccount } from "@/lib/demo";
import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requirePermission } from "@/lib/dal";
import { isStaff } from "@/lib/permissions";
import { validationError, type ActionResult } from "@/lib/action-result";
import {
  SMS_ALERT_KINDS,
  alertWhere,
  getAlertSettings,
  saveAlertSettings,
  unreadAlertCount,
  type AlertSettings,
} from "@/lib/alerts";

export type AlertItem = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  createdAt: string;
  unread: boolean;
};

async function staff() {
  const user = await getCurrentUser();
  return user && isStaff(user.role) ? user : null;
}

/** ঘণ্টা আইকন: না-পড়া কতগুলো (প্রতি মিনিটে) */
export async function alertCount(): Promise<number> {
  const user = await staff();
  if (!user) return 0;
  return unreadAlertCount(user);
}

/** খুললে শেষ ২০টা — আর সব "পড়া" হয়ে যায় */
export async function openAlerts(): Promise<AlertItem[]> {
  const user = await staff();
  if (!user) return [];
  const u = await prisma.user.findUnique({
    where: { id: user.id },
    select: { alertsReadAt: true },
  });
  const rows = await prisma.adminAlert.findMany({
    where: alertWhere(user.role),
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  await prisma.user.update({ where: { id: user.id }, data: { alertsReadAt: new Date() } });
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    body: r.body,
    href: r.href,
    createdAt: r.createdAt.toISOString(),
    unread: !u?.alertsReadAt || r.createdAt > u.alertsReadAt,
  }));
}

const settingsSchema = z.object({
  sms: z.object(
    Object.fromEntries(SMS_ALERT_KINDS.map((k) => [k, z.boolean()])) as Record<
      (typeof SMS_ALERT_KINDS)[number],
      z.ZodBoolean
    >,
  ),
  dailySummary: z.boolean(),
  stuckDays: z.coerce.number().int("পূর্ণ সংখ্যা").min(2, "২ থেকে ৩০ দিন").max(30, "২ থেকে ৩০ দিন"),
  incompleteThreshold: z.coerce
    .number()
    .int("পূর্ণ সংখ্যা")
    .min(1, "১ থেকে ১০০")
    .max(100, "১ থেকে ১০০"),
  courierDueDays: z.coerce
    .number()
    .int("পূর্ণ সংখ্যা")
    .min(1, "১ থেকে ৬০ দিন")
    .max(60, "১ থেকে ৬০ দিন"),
  courierDueAmount: z.coerce
    .number()
    .int("পূর্ণ সংখ্যা")
    .min(1000, "৳১,০০০ থেকে ৳১,০০,০০,০০০")
    .max(10_000_000, "৳১,০০০ থেকে ৳১,০০,০০,০০০"),
  returnStuckDays: z.coerce
    .number()
    .int("পূর্ণ সংখ্যা")
    .min(2, "২ থেকে ৬০ দিন")
    .max(60, "২ থেকে ৬০ দিন"),
  returnRate: z.coerce.number().int("পূর্ণ সংখ্যা").min(5, "৫% থেকে ৯০%").max(90, "৫% থেকে ৯০%"),
});

export async function saveAlertSettingsAction(input: unknown): Promise<ActionResult> {
  const user = await requirePermission("settings:manage");
  if (isDemoAccount(user)) return { ok: false, error: DEMO_SAVE_MSG };
  const p = settingsSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  await saveAlertSettings(p.data as AlertSettings);
  refresh();
  return { ok: true, message: "সেভ হয়েছে" };
}

export async function currentAlertSettings() {
  await requirePermission("settings:manage");
  return getAlertSettings();
}
