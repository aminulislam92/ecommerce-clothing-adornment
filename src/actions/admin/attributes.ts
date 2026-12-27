"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { slugify } from "@/lib/slug";
import { relabelVariantsUsing } from "@/lib/variant-label";
import { validationError, type ActionResult } from "@/lib/action-result";
import { attributeSchema, attributeValueSchema } from "@/validations/catalog";

const id = z.string().min(1).max(40);

function done(message: string): ActionResult {
  updateTag("catalog");
  refresh();
  return { ok: true, message };
}

export async function saveAttribute(
  attrId: string | null,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  await requirePermission("products:edit");
  const p = attributeSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  let slug = p.data.slug || slugify(p.data.name) || `attr-${Date.now().toString(36)}`;
  const nameTaken = await prisma.attribute.findFirst({
    where: { name: { equals: p.data.name, mode: "insensitive" }, NOT: { id: attrId ?? "" } },
    select: { id: true },
  });
  if (nameTaken) return { ok: false, error: "", fieldErrors: { name: ["এই নামে অ্যাট্রিবিউট আছে"] } };
  const taken = await prisma.attribute.findFirst({
    where: { slug, NOT: { id: attrId ?? "" } },
    select: { id: true },
  });
  if (taken) {
    // নিজে দেওয়া স্লাগ হলে জানানো; নাম থেকে বানানো হলে খালি একটা নেওয়া
    if (p.data.slug) return { ok: false, error: "", fieldErrors: { slug: ["এই স্লাগ আগেই আছে"] } };
    slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  }
  if (attrId) {
    // সাইজ/কালারের স্লাগ পুরনো ফিল্টারের সাথে যুক্ত — বদলানো যায় না
    const cur = await prisma.attribute.findUnique({
      where: { id: attrId },
      select: { slug: true },
    });
    if (!cur) return { ok: false, error: "পাওয়া যায়নি" };
    const keepSlug = cur.slug === "size" || cur.slug === "color";
    await prisma.attribute.update({
      where: { id: attrId },
      data: { name: p.data.name, kind: p.data.kind, ...(keepSlug ? {} : { slug }) },
    });
    updateTag("catalog");
    refresh();
    return { ok: true, message: "অ্যাট্রিবিউট সেভ হয়েছে", data: { id: attrId } };
  }
  const max = await prisma.attribute.aggregate({ _max: { position: true } });
  const created = await prisma.attribute.create({
    data: { ...p.data, slug, position: (max._max.position ?? -1) + 1 },
  });
  updateTag("catalog");
  refresh();
  return { ok: true, message: "অ্যাট্রিবিউট যোগ হয়েছে", data: { id: created.id } };
}

export async function deleteAttribute(attrId: string): Promise<ActionResult> {
  await requirePermission("products:edit");
  if (!id.safeParse(attrId).success) return { ok: false, error: "ভুল তথ্য" };
  const used = await prisma.productAttribute.count({ where: { attributeId: attrId } });
  if (used) return { ok: false, error: `${used}টি পণ্যে ব্যবহার হচ্ছে — আগে পণ্যগুলো থেকে সরান` };
  await prisma.attribute.delete({ where: { id: attrId } }).catch(() => null);
  return done("অ্যাট্রিবিউট মুছে ফেলা হয়েছে");
}

/** মান যোগ — পণ্যের ফর্ম থেকেও সরাসরি ডাকা হয় */
export async function addAttributeValue(
  attrId: string,
  input: unknown,
): Promise<ActionResult<{ id: string; value: string; hex: string | null; image: string | null }>> {
  await requirePermission("products:edit");
  if (!id.safeParse(attrId).success) return { ok: false, error: "ভুল তথ্য" };
  const p = attributeValueSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  const attr = await prisma.attribute.findUnique({ where: { id: attrId }, select: { id: true } });
  if (!attr) return { ok: false, error: "অ্যাট্রিবিউট পাওয়া যায়নি" };
  const existing = await prisma.attributeValue.findFirst({
    where: { attributeId: attrId, value: { equals: p.data.value, mode: "insensitive" } },
    select: { id: true, value: true, hex: true, image: true },
  });
  if (existing) return { ok: true, message: "আগে থেকেই আছে", data: existing };
  const max = await prisma.attributeValue.aggregate({
    where: { attributeId: attrId },
    _max: { position: true },
  });
  const v = await prisma.attributeValue.create({
    data: {
      attributeId: attrId,
      value: p.data.value,
      hex: p.data.hex ? p.data.hex.toUpperCase() : null,
      image: p.data.image || null,
      position: (max._max.position ?? -1) + 1,
    },
    select: { id: true, value: true, hex: true, image: true },
  });
  refresh();
  return { ok: true, message: "মান যোগ হয়েছে", data: v };
}

export async function updateAttributeValue(valueId: string, input: unknown): Promise<ActionResult> {
  await requirePermission("products:edit");
  if (!id.safeParse(valueId).success) return { ok: false, error: "ভুল তথ্য" };
  const p = attributeValueSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  const cur = await prisma.attributeValue.findUnique({ where: { id: valueId } });
  if (!cur) return { ok: false, error: "পাওয়া যায়নি" };
  const clash = await prisma.attributeValue.findFirst({
    where: {
      attributeId: cur.attributeId,
      value: { equals: p.data.value, mode: "insensitive" },
      NOT: { id: valueId },
    },
    select: { id: true },
  });
  if (clash) return { ok: false, error: "", fieldErrors: { value: ["এই মান আগেই আছে"] } };
  const n = await prisma.$transaction(async (tx) => {
    await tx.attributeValue.update({
      where: { id: valueId },
      data: {
        value: p.data.value,
        hex: p.data.hex ? p.data.hex.toUpperCase() : null,
        image: p.data.image || null,
      },
    });
    return cur.value !== p.data.value ? relabelVariantsUsing(tx, valueId) : 0;
  });
  return done(n ? `সেভ হয়েছে — ${n}টি ভ্যারিয়েন্টের নাম হালনাগাদ` : "সেভ হয়েছে");
}

export async function deleteAttributeValue(valueId: string): Promise<ActionResult> {
  await requirePermission("products:edit");
  if (!id.safeParse(valueId).success) return { ok: false, error: "ভুল তথ্য" };
  const used = await prisma.variantOption.count({ where: { valueId } });
  if (used) return { ok: false, error: `${used}টি ভ্যারিয়েন্টে ব্যবহার হচ্ছে — মোছা যাবে না` };
  await prisma.attributeValue.delete({ where: { id: valueId } }).catch(() => null);
  return done("মান মুছে ফেলা হয়েছে");
}

/** মানের ক্রম — দোকানে বোতামগুলো এই ক্রমে দেখায় */
export async function reorderAttributeValues(attrId: string, ids: string[]): Promise<ActionResult> {
  await requirePermission("products:edit");
  const parsed = z.array(id).max(300).safeParse(ids);
  if (!parsed.success || !id.safeParse(attrId).success) return { ok: false, error: "ভুল তথ্য" };
  await prisma.$transaction(
    parsed.data.map((v, position) =>
      prisma.attributeValue.updateMany({
        where: { id: v, attributeId: attrId },
        data: { position },
      }),
    ),
  );
  return done("ক্রম সেভ হয়েছে");
}
