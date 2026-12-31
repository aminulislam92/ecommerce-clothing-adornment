"use server";

import { DEMO_SAVE_MSG, isDemoAccount } from "@/lib/demo";
import { refresh, updateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { validationError, type ActionResult } from "@/lib/action-result";
import { settingsSchema, type SettingsInput } from "@/validations/settings";

export async function saveSettings(input: SettingsInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "settings:manage")) return { ok: false, error: "অনুমতি নেই" };
  if (isDemoAccount(user)) return { ok: false, error: DEMO_SAVE_MSG };
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const d = parsed.data;

  // আগের মানের সাথে মিলিয়ে — ভবিষ্যতে অন্য কোথাও থেকে যোগ হওয়া ঘর হারাবে না
  const prev = await prisma.setting.findMany({ where: { key: { in: ["site", "delivery"] } } });
  const old = (k: string) =>
    (prev.find((r) => r.key === k)?.value ?? {}) as Record<string, unknown>;
  const site = {
    ...old("site"),
    name: d.name,
    logo: d.logo || null,
    favicon: d.favicon || null,
    banner: d.banner || null,
    bannerMobile: d.bannerMobile || null,
    bannerLink: d.bannerLink || null,
    phone: d.phone,
    whatsapp: d.whatsapp,
    messenger: d.messenger,
    address: d.address || "",
    primaryColor: d.primaryColor,
    productZoom: d.productZoom,
  };
  const delivery = {
    ...old("delivery"),
    insideDhaka: d.insideDhaka,
    subDhaka: d.subDhaka,
    outsideDhaka: d.outsideDhaka,
  };
  await prisma.$transaction([
    prisma.setting.upsert({
      where: { key: "site" },
      update: { value: site },
      create: { key: "site", value: site },
    }),
    prisma.setting.upsert({
      where: { key: "delivery" },
      update: { value: delivery },
      create: { key: "delivery", value: delivery },
    }),
  ]);
  updateTag("settings");
  refresh();
  return { ok: true, message: "সেটিংস সেভ হয়েছে — দোকানে এখনই দেখা যাবে" };
}
