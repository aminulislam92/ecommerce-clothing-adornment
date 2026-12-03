import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { unitPrice } from "@/lib/pricing";

// গেস্ট কার্ট: কুকিতে শুধু একটা র‍্যান্ডম আইডি, আসল কার্ট ডাটাবেসে।
// কুকি httpOnly, তাই জাভাস্ক্রিপ্ট দিয়ে চুরি করা যায় না; লগইন ছাড়াই কেনা যায় (দেশে বেশিরভাগ কাস্টমার এভাবেই কেনেন)।
export const CART_COOKIE = "cart";
export const CART_MAX_AGE = 60 * 60 * 24 * 30; // ৩০ দিন
import { MAX_LINE_QTY_CLIENT } from "@/lib/cart-limits";
export const MAX_LINE_QTY = MAX_LINE_QTY_CLIENT;
export const LAST_ORDER_COOKIE = "last_order"; // সাকসেস পেজে পুরো তথ্য শুধু যিনি অর্ডার করেছেন তাকে

export async function readCartSessionId() {
  const jar = await cookies();
  const v = jar.get(CART_COOKIE)?.value;
  return v && /^[a-zA-Z0-9-]{20,64}$/.test(v) ? v : null;
}

export type CartLine = {
  id: string;
  variantId: string;
  productId: string;
  slug: string;
  title: string;
  image: string | null;
  variantInfo: string | null;
  price: number;
  quantity: number;
  stock: number;
  available: boolean; // পণ্য চালু আছে ও স্টক আছে
};

export function variantLabel(v: { color: string | null; size: string | null }) {
  return [v.color, v.size && `সাইজ ${v.size}`].filter(Boolean).join(", ") || null;
}

/** কার্টের লাইনগুলো — দাম সবসময় এখনকার ডাটাবেস থেকে */
export async function getCartLines(sessionId = undefined as string | null | undefined) {
  const sid = sessionId === undefined ? await readCartSessionId() : sessionId;
  if (!sid) return [];
  const cart = await prisma.cart.findUnique({
    where: { sessionId: sid },
    include: {
      items: {
        orderBy: { id: "asc" },
        include: {
          variant: {
            include: {
              product: {
                select: {
                  id: true,
                  slug: true,
                  name: true,
                  nameBn: true,
                  basePrice: true,
                  salePrice: true,
                  isActive: true,
                  images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!cart) return [];
  return cart.items.map((item): CartLine => {
    const v = item.variant;
    const p = v.product;
    const price = unitPrice(v.price === null ? null : Number(v.price), {
      basePrice: Number(p.basePrice),
      salePrice: p.salePrice === null ? null : Number(p.salePrice),
    });
    return {
      id: item.id,
      variantId: v.id,
      productId: p.id,
      slug: p.slug,
      title: p.nameBn || p.name,
      image: p.images[0]?.url ?? null,
      variantInfo: variantLabel(v),
      price,
      quantity: item.quantity,
      stock: v.stock,
      available: p.isActive && v.stock >= item.quantity,
    };
  });
}

export async function getCartCount() {
  const sid = await readCartSessionId();
  if (!sid) return 0;
  const agg = await prisma.cartItem.aggregate({
    where: { cart: { sessionId: sid } },
    _sum: { quantity: true },
  });
  return agg._sum.quantity ?? 0;
}
