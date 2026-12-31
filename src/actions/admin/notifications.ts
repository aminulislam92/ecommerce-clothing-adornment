"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { sendSms } from "@/lib/sms";
import { getSite } from "@/lib/catalog";
import { siteOrigin } from "@/lib/seo";
import { DEMO_SAVE_MSG, isDemoAccount } from "@/lib/demo";
import {
  AUTO_KINDS,
  audienceUsers,
  notifyUsers,
  saveCustomerNotifySettings,
  type Audience,
} from "@/lib/customer-notify";

const audienceSchema = z.enum(["ALL", "BUYERS", "WISHLIST"]);

/** পাঠানোর আগে কতজন পাবেন (আর কতজনের নম্বর আছে — SMS) */
export async function countAudience(audience: unknown, productId: unknown) {
  await requirePermission("notifications:send");
  const a = audienceSchema.safeParse(audience);
  if (!a.success) return { customers: 0, withPhone: 0 };
  const pid = typeof productId === "string" ? productId : null;
  if (a.data === "WISHLIST" && !pid) return { customers: 0, withPhone: 0 };
  const users = await audienceUsers(a.data, pid);
  return { customers: users.length, withPhone: users.filter((u) => u.phone).length };
}

const sendSchema = z
  .object({
    title: z.string().trim().min(3, "শিরোনাম লিখুন").max(70, "৭০ অক্ষরের মধ্যে"),
    body: z.string().trim().min(5, "কী বলতে চান লিখুন").max(240, "২৪০ অক্ষরের মধ্যে"),
    // শুধু নিজের সাইটের পাতা — যেমন /category/sharee
    href: z
      .string()
      .trim()
      .max(200)
      .refine(
        (v) => !v || (/^\/[^/\\]/.test(v) && !/\s/.test(v)) || v === "/",
        "নিজের সাইটের পাতার ঠিকানা দিন, যেমন /products",
      ),
    audience: audienceSchema,
    productId: z.string().max(40).optional().nullable(),
    sms: z.boolean(),
  })
  .refine((v) => v.audience !== "WISHLIST" || !!v.productId, {
    path: ["productId"],
    message: "কোন পণ্য বাছুন",
  });

export async function sendBroadcast(input: unknown): Promise<ActionResult> {
  const user = await requirePermission("notifications:send");
  const p = sendSchema.safeParse(input);
  if (!p.success) {
    const fe = z.flattenError(p.error).fieldErrors;
    return { ok: false, error: "ফর্মে ভুল আছে", fieldErrors: fe as Record<string, string[]> };
  }
  if (!rateLimit(`broadcast:${user.id}`, 1, 60 * 1000).ok)
    return { ok: false, error: "এক মিনিটে একবারের বেশি পাঠানো যায় না" };
  const d = p.data;
  const users = await audienceUsers(d.audience as Audience, d.productId);
  if (!users.length) return { ok: false, error: "এই দলে কোনো কাস্টমার নেই" };

  const b = await prisma.notificationBroadcast.create({
    data: {
      title: d.title,
      body: d.body,
      href: d.href || null,
      audience: d.audience,
      productId: d.audience === "WISHLIST" ? d.productId : null,
      createdById: user.id,
    },
  });
  const sent = await notifyUsers(
    users.map((u) => u.id),
    {
      kind: "OFFER",
      title: d.title,
      body: d.body,
      href: d.href || null,
      refKey: `offer:${b.id}`,
      broadcastId: b.id,
    },
  );
  const phones = d.sms
    ? [...new Set(users.map((u) => u.phone).filter(Boolean))].slice(0, 2000)
    : [];
  await prisma.notificationBroadcast.update({
    where: { id: b.id },
    data: { sentCount: sent, smsCount: phones.length },
  });
  if (phones.length) {
    const [site, origin] = await Promise.all([getSite(), siteOrigin()]);
    const text = `${site.name}: ${d.title} — ${d.body}${d.href ? ` ${origin}${d.href}` : ""}`;
    // অনেকগুলো SMS — উত্তর দেওয়ার পরে পাঠানো
    after(async () => {
      for (const to of phones)
        await sendSms({ to: to!, message: text, purpose: "OFFER" }).catch(() => {});
    });
  }
  revalidatePath("/admin/notifications");
  return {
    ok: true,
    message: `${sent.toLocaleString("bn-BD")} জন কাস্টমারকে পাঠানো হয়েছে${phones.length ? `, ${phones.length.toLocaleString("bn-BD")}টি SMS যাচ্ছে` : ""}`,
  };
}

const settingsSchema = z.object(
  Object.fromEntries(AUTO_KINDS.map((k) => [k, z.boolean()])) as Record<
    (typeof AUTO_KINDS)[number],
    z.ZodBoolean
  >,
);

export async function saveCustomerNotifySettingsAction(input: unknown): Promise<ActionResult> {
  const user = await requirePermission("settings:manage");
  if (isDemoAccount(user)) return { ok: false, error: DEMO_SAVE_MSG };
  const p = settingsSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "ভুল অনুরোধ" };
  await saveCustomerNotifySettings(p.data);
  revalidatePath("/admin/notifications");
  return { ok: true, message: "সেভ হয়েছে" };
}
