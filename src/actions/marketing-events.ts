"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { unitPrice } from "@/lib/pricing";
import { rateLimit } from "@/lib/rate-limit";
import { getCartLines } from "@/lib/cart";
import { readAttribution } from "@/lib/attribution";
import { getCurrentUser } from "@/lib/dal";
import {
  getMarketing,
  isGa4ServerReady,
  isMetaServerReady,
  isTiktokServerReady,
} from "@/lib/marketing";
import { sendServerEvent } from "@/lib/server-events";

// ব্রাউজারের পিক্সেল যে ইভেন্ট পাঠায়, সার্ভার থেকেও একই eventId দিয়ে —
// দাম/পণ্য ব্রাউজারের কথায় নয়, ডাটাবেস থেকে নেওয়া হয় (কেউ ভুয়া মূল্য পাঠাতে পারে না)

const schema = z.object({
  name: z.enum(["ViewContent", "AddToCart", "InitiateCheckout"]),
  eventId: z.string().min(8).max(64),
  productId: z.string().max(40).optional(),
  variantId: z.string().max(40).optional(),
  quantity: z.number().int().min(1).max(99).optional(),
  url: z.string().max(500).optional(),
});

export async function trackServerEvent(input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return;
  const d = parsed.data;
  const m = await getMarketing();
  if (!isMetaServerReady(m) && !isTiktokServerReady(m) && !isGa4ServerReady(m)) return;
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`mk-ev:${ip}`, 120, 10 * 60 * 1000).ok) return;

  let value: number | undefined;
  let contents: { id: string; quantity: number; price: number; name?: string }[] = [];
  let contentType: "product" | "product_group" = "product";

  if (d.name === "ViewContent" && d.productId) {
    const p = await prisma.product.findFirst({
      where: { id: d.productId, isActive: true },
      select: {
        id: true,
        name: true,
        nameBn: true,
        minPrice: true,
        salePrice: true,
        basePrice: true,
      },
    });
    if (!p) return;
    const price = Number(p.minPrice) || Number(p.salePrice ?? p.basePrice);
    value = price;
    contentType = "product_group";
    contents = [{ id: p.id, quantity: 1, price, name: p.nameBn || p.name }];
  } else if (d.name === "AddToCart" && d.variantId) {
    const v = await prisma.productVariant.findUnique({
      where: { id: d.variantId },
      select: {
        id: true,
        price: true,
        salePrice: true,
        product: { select: { name: true, nameBn: true, salePrice: true, basePrice: true } },
      },
    });
    if (!v) return;
    const price = unitPrice(v, v.product);
    const qty = d.quantity ?? 1;
    value = price * qty;
    contents = [{ id: v.id, quantity: qty, price, name: v.product.nameBn || v.product.name }];
  } else if (d.name === "InitiateCheckout") {
    const lines = await getCartLines();
    if (!lines.length) return;
    contents = lines.map((l) => ({
      id: l.variantId,
      quantity: l.quantity,
      price: l.price,
      name: l.title,
    }));
    value = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  } else return;

  const [attr, user] = await Promise.all([readAttribution(), getCurrentUser()]);
  await sendServerEvent(
    {
      name: d.name,
      eventId: d.eventId,
      url: d.url,
      value,
      contents,
      contentType,
      user: {
        ...attr.tracking,
        phone: user?.phone,
        email: user?.email,
        externalId: user?.id,
      },
    },
    m,
  );
}
