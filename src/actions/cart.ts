"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { CART_COOKIE, CART_MAX_AGE, MAX_LINE_QTY, readCartSessionId } from "@/lib/cart";

type CartResult = { ok: true; count: number } | { ok: false; error: string };

const idSchema = z.string().min(1).max(40);
const qtySchema = z.number().int().min(1).max(MAX_LINE_QTY);

async function countFor(cartId: string) {
  const agg = await prisma.cartItem.aggregate({ where: { cartId }, _sum: { quantity: true } });
  return agg._sum.quantity ?? 0;
}

/** কুকির কার্ট — না থাকলে নতুন বানিয়ে কুকি বসায় */
async function ensureCart() {
  let sid = await readCartSessionId();
  if (!sid) {
    sid = randomUUID();
    (await cookies()).set(CART_COOKIE, sid, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: CART_MAX_AGE,
    });
  }
  return prisma.cart.upsert({ where: { sessionId: sid }, create: { sessionId: sid }, update: {} });
}

export async function addToCart(variantId: string, quantity = 1): Promise<CartResult> {
  const id = idSchema.safeParse(variantId);
  const qty = qtySchema.safeParse(quantity);
  if (!id.success || !qty.success) return { ok: false, error: "ভুল অনুরোধ" };

  const variant = await prisma.productVariant.findUnique({
    where: { id: id.data },
    select: { id: true, stock: true, product: { select: { isActive: true } } },
  });
  if (!variant || !variant.product.isActive)
    return { ok: false, error: "পণ্যটি এখন পাওয়া যাচ্ছে না" };
  if (variant.stock < 1) return { ok: false, error: "স্টক শেষ" };

  const cart = await ensureCart();
  const existing = await prisma.cartItem.findUnique({
    where: { cartId_variantId: { cartId: cart.id, variantId: variant.id } },
  });
  const limit = Math.min(variant.stock, MAX_LINE_QTY);
  const next = Math.min((existing?.quantity ?? 0) + qty.data, limit);
  if (existing && existing.quantity >= limit)
    return { ok: false, error: `এই পণ্যের সর্বোচ্চ ${limit}টি কার্টে রাখা যায়` };

  await prisma.cartItem.upsert({
    where: { cartId_variantId: { cartId: cart.id, variantId: variant.id } },
    create: { cartId: cart.id, variantId: variant.id, quantity: next },
    update: { quantity: next },
  });
  await linkCartToUser(cart.id);
  refresh();
  return { ok: true, count: await countFor(cart.id) };
}

/** লগইন করা কাস্টমারের কার্ট চিহ্নিত — কেনা শেষ না করলে অসম্পূর্ণ তালিকায় আসে (recovery.ts) */
async function linkCartToUser(cartId: string) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      await prisma.cart.update({ where: { id: cartId }, data: { updatedAt: new Date() } });
      return;
    }
    // একজনের একটাই চিহ্নিত কার্ট — অন্য ডিভাইসের পুরনোটা থেকে চিহ্ন সরানো
    await prisma.cart.updateMany({
      where: { userId: user.id, id: { not: cartId } },
      data: { userId: null },
    });
    await prisma.cart.update({
      where: { id: cartId },
      data: { userId: user.id, updatedAt: new Date() },
    });
  } catch {
    // চিহ্ন না বসলেও কার্টে যোগ হয়েছে
  }
}

/** নিজের কার্টের আইটেম কিনা যাচাই করে তবেই বদলায় */
async function ownItem(itemId: string) {
  const sid = await readCartSessionId();
  if (!sid || !idSchema.safeParse(itemId).success) return null;
  return prisma.cartItem.findFirst({
    where: { id: itemId, cart: { sessionId: sid } },
    include: { variant: { select: { stock: true } } },
  });
}

export async function updateCartItem(itemId: string, quantity: number): Promise<CartResult> {
  const item = await ownItem(itemId);
  if (!item) return { ok: false, error: "আইটেমটি কার্টে নেই" };
  const qty = qtySchema.safeParse(quantity);
  if (!qty.success) return { ok: false, error: `১ থেকে ${MAX_LINE_QTY}টির মধ্যে দিন` };
  if (qty.data > item.variant.stock)
    return { ok: false, error: `স্টকে আছে মাত্র ${item.variant.stock}টি` };
  await prisma.cartItem.update({ where: { id: item.id }, data: { quantity: qty.data } });
  refresh();
  return { ok: true, count: await countFor(item.cartId) };
}

export async function removeCartItem(itemId: string): Promise<CartResult> {
  const item = await ownItem(itemId);
  if (!item) return { ok: false, error: "আইটেমটি কার্টে নেই" };
  await prisma.cartItem.delete({ where: { id: item.id } });
  refresh();
  return { ok: true, count: await countFor(item.cartId) };
}
