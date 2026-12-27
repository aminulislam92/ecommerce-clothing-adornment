import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { requestOrigin } from "@/lib/request-origin";
import { prisma } from "@/lib/prisma";
import { CART_COOKIE, CART_MAX_AGE, MAX_LINE_QTY, readCartSessionId } from "@/lib/cart";
import { SRC_COOKIE } from "@/lib/attribution";
import { rateLimit } from "@/lib/rate-limit";

// রিকভারি SMS-এর লিংক — ফেলে যাওয়া পণ্যগুলো কার্টে ফিরিয়ে চেকআউটে নিয়ে যায়।
// এখনকার দাম আর স্টকই খাটে (কার্ট সবসময় ডাটাবেস থেকে দাম নেয়)।
export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const home = new URL("/cart", requestOrigin(req));
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(token) || !rateLimit(`restore:${ip}`, 20, 10 * 60 * 1000).ok)
    return NextResponse.redirect(home);
  const draft = await prisma.incompleteCheckout.findUnique({ where: { restoreToken: token } });
  if (!draft || draft.status === "CONVERTED") return NextResponse.redirect(home);

  const jar = await cookies();
  let sid = await readCartSessionId();
  if (!sid) {
    sid = randomUUID();
    jar.set(CART_COOKIE, sid, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: CART_MAX_AGE,
    });
  }
  const cart = await prisma.cart.upsert({
    where: { sessionId: sid },
    create: { sessionId: sid },
    update: {},
  });
  const items = (draft.items as { variantId?: string; quantity?: number }[]).filter(
    (i) => typeof i.variantId === "string",
  );
  const variants = await prisma.productVariant.findMany({
    where: {
      id: { in: items.map((i) => i.variantId!) },
      product: { isActive: true },
      stock: { gt: 0 },
    },
    select: { id: true, stock: true },
  });
  for (const v of variants) {
    const want = Math.max(1, Math.floor(items.find((i) => i.variantId === v.id)?.quantity ?? 1));
    const qty = Math.min(want, v.stock, MAX_LINE_QTY);
    await prisma.cartItem.upsert({
      where: { cartId_variantId: { cartId: cart.id, variantId: v.id } },
      create: { cartId: cart.id, variantId: v.id, quantity: qty },
      update: { quantity: qty },
    });
  }
  // এই খসড়া এখন এই কার্টের — অর্ডার হলে "উদ্ধার হয়েছে" চিহ্ন পড়বে
  await prisma.incompleteCheckout
    .update({ where: { id: draft.id }, data: { sessionId: sid } })
    .catch(() => {});
  // রিপোর্টে "রিকভারি SMS" উৎস হিসেবে দেখাবে
  jar.set(
    SRC_COOKIE,
    encodeURIComponent(
      JSON.stringify({
        s: "recovery",
        m: "sms",
        c: "cart-recovery",
        l: "/cart/restore",
        ts: Date.now(),
      }),
    ),
    { path: "/", sameSite: "lax", maxAge: 30 * 24 * 3600 },
  );
  return NextResponse.redirect(
    new URL(variants.length ? "/checkout" : "/cart", requestOrigin(req)),
  );
}
