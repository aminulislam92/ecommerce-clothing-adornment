"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { nestedValidationError, validationError, type ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { DEMO_SAVE_MSG, isDemoAccount } from "@/lib/demo";
import {
  cancelFlashSale,
  saveAnnouncementSettings,
  saveAutoOffers,
  settleFlashSales,
} from "@/lib/offers";

// <input type="datetime-local"> — বাংলাদেশ সময় ধরে
const dhaka = (v: string) => new Date(`${v.slice(0, 16)}:00+06:00`);
const localDT = z
  .string()
  .trim()
  .refine((v) => !v || !Number.isNaN(dhaka(v).getTime()), "সঠিক সময় দিন");

// শুধু নিজের সাইটের পাতা
const internalHref = z
  .string()
  .trim()
  .max(200)
  .refine(
    (v) => !v || v === "/" || (/^\/[^/\\]/.test(v) && !/\s/.test(v)),
    "নিজের সাইটের পাতা দিন, যেমন /products",
  );

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "রং দিন (#rrggbb)");

const announcementsSchema = z.object({
  enabled: z.boolean(),
  speed: z.coerce.number().int().min(8, "অন্তত ৮").max(120, "১২০-এর মধ্যে"),
  bg: hex,
  fg: hex,
  items: z
    .array(
      z
        .object({
          id: z.string().min(1).max(40),
          text: z.string().trim().min(2, "লেখা দিন").max(140, "১৪০ অক্ষরের মধ্যে"),
          href: internalHref,
          code: z
            .string()
            .trim()
            .toUpperCase()
            .refine((v) => !v || /^[A-Z0-9_-]{3,30}$/.test(v), "কোড: ইংরেজি অক্ষর/সংখ্যা"),
          startsAt: localDT,
          endsAt: localDT,
          isActive: z.boolean(),
        })
        .refine((i) => !i.startsAt || !i.endsAt || dhaka(i.startsAt) < dhaka(i.endsAt), {
          path: ["endsAt"],
          message: "শুরুর পরে দিন",
        }),
    )
    .max(10, "১০টির বেশি নয়"),
});

export async function saveAnnouncementsAction(input: unknown): Promise<ActionResult> {
  const user = await requirePermission("coupons:manage");
  if (isDemoAccount(user)) return { ok: false, error: DEMO_SAVE_MSG };
  const p = announcementsSchema.safeParse(input);
  if (!p.success) return nestedValidationError(p.error);
  const d = p.data;
  await saveAnnouncementSettings({
    ...d,
    items: d.items.map((i) => ({
      id: i.id,
      text: i.text,
      href: i.href || null,
      code: i.code || null,
      startsAt: i.startsAt ? dhaka(i.startsAt).toISOString() : null,
      endsAt: i.endsAt ? dhaka(i.endsAt).toISOString() : null,
      isActive: i.isActive,
    })),
  });
  updateTag("settings");
  return { ok: true, message: "অফার বার সেভ হয়েছে" };
}

const autoSchema = z.object({
  freeDeliveryMin: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : v),
    z.coerce.number().int().min(1, "০-এর বেশি দিন").max(10_000_000).nullable(),
  ),
  tiers: z
    .array(
      z
        .object({
          min: z.coerce.number().int().min(1, "০-এর বেশি দিন").max(10_000_000),
          type: z.enum(["PERCENT", "FIXED"]),
          value: z.coerce.number().positive("০-এর বেশি দিন").max(1_000_000),
          maxDiscount: z.preprocess(
            (v) => (v === "" || v === null || v === undefined ? null : v),
            z.coerce.number().positive().max(1_000_000).nullable(),
          ),
        })
        .refine((t) => t.type !== "PERCENT" || t.value <= 50, {
          path: ["value"],
          message: "৫০%-এর বেশি নয়",
        }),
    )
    .max(3, "৩টির বেশি ধাপ নয়"),
});

export async function saveAutoOffersAction(input: unknown): Promise<ActionResult> {
  const user = await requirePermission("coupons:manage");
  if (isDemoAccount(user)) return { ok: false, error: DEMO_SAVE_MSG };
  const p = autoSchema.safeParse(input);
  if (!p.success) return nestedValidationError(p.error);
  await saveAutoOffers({
    freeDeliveryMin: p.data.freeDeliveryMin,
    tiers: p.data.tiers.sort((a, b) => a.min - b.min),
  });
  refresh();
  return { ok: true, message: "অফার সেভ হয়েছে" };
}

const flashSchema = z
  .object({
    name: z.string().trim().min(2, "নাম দিন").max(60),
    startsAt: localDT.refine((v) => !!v, "শুরুর সময় দিন"),
    endsAt: localDT.refine((v) => !!v, "শেষের সময় দিন"),
    type: z.enum(["PERCENT", "FIXED"]),
    value: z.coerce.number().positive("০-এর বেশি দিন").max(1_000_000),
    productIds: z.array(z.string().max(40)).min(1, "অন্তত একটা পণ্য বাছুন").max(300),
  })
  .superRefine((v, ctx) => {
    if (v.type === "PERCENT" && v.value > 90)
      ctx.addIssue({ code: "custom", path: ["value"], message: "৯০%-এর বেশি নয়" });
    if (v.startsAt && v.endsAt && dhaka(v.startsAt) >= dhaka(v.endsAt))
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "শুরুর পরে দিন" });
    if (v.endsAt && dhaka(v.endsAt) <= new Date())
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "সামনের সময় দিন" });
  });

export async function createFlashSale(input: unknown): Promise<ActionResult> {
  const user = await requirePermission("coupons:manage");
  const p = flashSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  const d = p.data;
  const startsAt = dhaka(d.startsAt);
  const endsAt = dhaka(d.endsAt);
  // একই পণ্য একই সময়ে দুটো সেলে নয়
  const clash = await prisma.flashSale.findFirst({
    where: {
      status: { in: ["SCHEDULED", "ACTIVE", "STARTING"] },
      productIds: { hasSome: d.productIds },
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    select: { name: true },
  });
  if (clash)
    return {
      ok: false,
      error: `কিছু পণ্য একই সময়ে "${clash.name}" সেলে আছে`,
      fieldErrors: { productIds: [`কিছু পণ্য একই সময়ে "${clash.name}" সেলে আছে`] },
    };
  await prisma.flashSale.create({
    data: {
      name: d.name,
      startsAt,
      endsAt,
      type: d.type,
      value: d.value,
      productIds: d.productIds,
      createdById: user.id,
    },
  });
  // শুরুর সময় পেরিয়ে থাকলে এখনই চালু
  await settleFlashSales();
  updateTag("catalog");
  refresh();
  return {
    ok: true,
    message:
      startsAt <= new Date() ? "ফ্ল্যাশ সেল চালু হয়েছে" : "ফ্ল্যাশ সেল তৈরি হয়েছে — সময়মতো চালু হবে",
  };
}

export async function cancelFlashSaleAction(id: string): Promise<ActionResult> {
  await requirePermission("coupons:manage");
  if (typeof id !== "string") return { ok: false, error: "ভুল অনুরোধ" };
  const done = await cancelFlashSale(id);
  if (!done) return { ok: false, error: "এই সেল আর বাতিল করা যায় না" };
  updateTag("catalog");
  refresh();
  return { ok: true, message: "সেল বাতিল — আগের দাম ফিরেছে" };
}
