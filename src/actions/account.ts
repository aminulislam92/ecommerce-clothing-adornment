"use server";

import { refresh } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { findDistrict } from "@/data/bd-districts";
import { MAX_ADDRESSES } from "@/lib/addresses";
import { addressSchema } from "@/validations/address";
import { validationError, type ActionResult } from "@/lib/action-result";

// ───────── ঠিকানা বই ─────────

/** id দিলে বদলায়, না দিলে নতুন; প্রথম ঠিকানা নিজে থেকেই ডিফল্ট */
export async function saveAddress(id: string | null, input: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "আগে লগইন করুন" };
  const parsed = addressSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const d = parsed.data;
  const data = {
    name: d.name,
    phone: d.phone,
    division: findDistrict(d.district)!.division,
    district: d.district,
    dhakaArea: d.district === "Dhaka" ? (d.dhakaArea ?? null) : null,
    upazila: d.area,
    fullAddress: d.address,
  };

  try {
    await prisma.$transaction(async (tx) => {
      const count = await tx.address.count({ where: { userId: user.id } });
      if (id) {
        const own = await tx.address.findFirst({ where: { id, userId: user.id } });
        if (!own) throw new Error("NOT_FOUND");
      } else if (count >= MAX_ADDRESSES) throw new Error("LIMIT");
      const makeDefault = d.isDefault || count === 0;
      if (makeDefault)
        await tx.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
      if (id)
        await tx.address.update({
          where: { id },
          data: { ...data, ...(makeDefault ? { isDefault: true } : {}) },
        });
      else await tx.address.create({ data: { ...data, userId: user.id, isDefault: makeDefault } });
    });
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (m === "LIMIT")
      return { ok: false, error: `সর্বোচ্চ ${MAX_ADDRESSES}টি ঠিকানা রাখা যায় — পুরনো একটা মুছুন` };
    if (m === "NOT_FOUND") return { ok: false, error: "ঠিকানা পাওয়া যায়নি" };
    throw e;
  }
  refresh();
  return { ok: true, message: id ? "ঠিকানা বদলেছে" : "ঠিকানা সেভ হয়েছে" };
}

export async function deleteAddress(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "আগে লগইন করুন" };
  const a = await prisma.address.findFirst({ where: { id, userId: user.id } });
  if (!a) return { ok: false, error: "ঠিকানা পাওয়া যায়নি" };
  await prisma.$transaction(async (tx) => {
    await tx.address.delete({ where: { id } });
    // ডিফল্টটা মুছলে সবচেয়ে নতুনটা ডিফল্ট হয়
    if (a.isDefault) {
      const next = await tx.address.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
      });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
  });
  refresh();
  return { ok: true, message: "ঠিকানা মোছা হয়েছে" };
}

export async function setDefaultAddress(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "আগে লগইন করুন" };
  const a = await prisma.address.findFirst({ where: { id, userId: user.id } });
  if (!a) return { ok: false, error: "ঠিকানা পাওয়া যায়নি" };
  await prisma.$transaction([
    prisma.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } }),
    prisma.address.update({ where: { id }, data: { isDefault: true } }),
  ]);
  refresh();
  return { ok: true, message: "ডিফল্ট ঠিকানা বদলেছে" };
}

// ───────── উইশলিস্ট ─────────

export type WishlistResult =
  | { ok: true; saved: boolean }
  | { ok: false; needLogin: true }
  | { ok: false; needLogin?: false; error: string };

/** লগইন করা কাস্টমারের পছন্দের পণ্যগুলো (কার্ডের ♡ আর হেডারের সংখ্যার জন্য); লগইন না থাকলে null */
export async function myWishlistIds(): Promise<string[] | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const rows = await prisma.wishlistItem.findMany({
    where: { userId: user.id, product: { isActive: true } },
    select: { productId: true },
    take: 200,
  });
  return rows.map((r) => r.productId);
}

export async function toggleWishlist(productId: string): Promise<WishlistResult> {
  if (typeof productId !== "string") return { ok: false, error: "ভুল অনুরোধ" };
  const user = await getCurrentUser();
  if (!user) return { ok: false, needLogin: true };
  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true },
    select: { id: true },
  });
  if (!product) return { ok: false, error: "পণ্যটি আর নেই" };
  const key = { userId_productId: { userId: user.id, productId } };
  const existing = await prisma.wishlistItem.findUnique({ where: key });
  if (existing) await prisma.wishlistItem.delete({ where: key });
  else {
    if ((await prisma.wishlistItem.count({ where: { userId: user.id } })) >= 200)
      return { ok: false, error: "পছন্দের তালিকা ভরে গেছে — কিছু সরিয়ে নিন" };
    await prisma.wishlistItem.create({ data: { userId: user.id, productId } });
  }
  return { ok: true, saved: !existing };
}
