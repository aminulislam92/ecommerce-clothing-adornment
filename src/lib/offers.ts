import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { CartLine } from "@/lib/cart";
import {
  autoOfferFor,
  computeTotals,
  couponSummary,
  evaluateCoupon,
  lineEligible,
  regularPrice,
  type AutoOffers,
  type CouponLike,
  type OfferLine,
} from "@/lib/pricing";

// অফার — স্ক্রলিং বার, কোড ছাড়া অফার, কুপন ২.০, ফ্ল্যাশ সেল

// ───────────── স্ক্রলিং অফার বার ─────────────

export type Announcement = {
  id: string;
  text: string;
  href: string | null;
  code: string | null;
  startsAt: string | null; // ISO
  endsAt: string | null;
  isActive: boolean;
};
export type AnnouncementSettings = {
  enabled: boolean;
  // সেকেন্ডে পুরো লেখা একবার পার হতে (বেশি = ধীর)
  speed: number;
  bg: string;
  fg: string;
  items: Announcement[];
};
export const DEFAULT_ANNOUNCEMENTS: AnnouncementSettings = {
  enabled: false,
  speed: 30,
  bg: "#111827",
  fg: "#ffffff",
  items: [],
};

export async function getAnnouncementSettings(): Promise<AnnouncementSettings> {
  const row = await prisma.setting.findUnique({ where: { key: "announcements" } });
  return { ...DEFAULT_ANNOUNCEMENTS, ...((row?.value ?? {}) as Partial<AnnouncementSettings>) };
}

export async function saveAnnouncementSettings(v: AnnouncementSettings) {
  await prisma.setting.upsert({
    where: { key: "announcements" },
    create: { key: "announcements", value: v },
    update: { value: v },
  });
}

/** দোকানের জন্য — চালু আর আজকের তারিখে পড়ে এমন মেসেজ (তারিখ দেখা হয় ব্রাউজারে না, এখানে) */
export async function liveAnnouncements() {
  "use cache";
  cacheTag("settings");
  // তারিখমতো চালু/বন্ধ যেন ঘণ্টাখানেকের মধ্যে ধরা পড়ে
  cacheLife("hours");
  const s = await getAnnouncementSettings();
  if (!s.enabled) return null;
  return { ...s, items: s.items.filter((i) => i.isActive && i.text.trim()) };
}

// ───────────── কোড ছাড়া অফার ─────────────

export async function getAutoOffers(): Promise<AutoOffers> {
  const row = await prisma.setting.findUnique({ where: { key: "offers" } });
  const v = (row?.value ?? {}) as Partial<AutoOffers>;
  return { freeDeliveryMin: v.freeDeliveryMin ?? null, tiers: v.tiers ?? [] };
}

export async function saveAutoOffers(v: AutoOffers) {
  await prisma.setting.upsert({
    where: { key: "offers" },
    create: { key: "offers", value: v },
    update: { value: v },
  });
}

// ───────────── কুপন ─────────────

const couponLike = (c: {
  type: CouponLike["type"];
  value: unknown;
  minOrder: unknown;
  maxUses: number | null;
  usedCount: number;
  expiresAt: Date | null;
  isActive: boolean;
  startsAt: Date | null;
  maxDiscount: unknown;
  perCustomer: number | null;
  firstOrderOnly: boolean;
  scope: string;
  categoryIds: string[];
  productIds: string[];
  allowSaleItems: boolean;
}): CouponLike => ({
  type: c.type,
  value: Number(c.value),
  minOrder: Number(c.minOrder),
  maxUses: c.maxUses,
  usedCount: c.usedCount,
  expiresAt: c.expiresAt,
  isActive: c.isActive,
  startsAt: c.startsAt,
  maxDiscount: c.maxDiscount === null ? null : Number(c.maxDiscount),
  perCustomer: c.perCustomer,
  firstOrderOnly: c.firstOrderOnly,
  scope: (c.scope as CouponLike["scope"]) ?? "ALL",
  categoryIds: c.categoryIds,
  productIds: c.productIds,
  allowSaleItems: c.allowSaleItems,
});

export async function findCoupon(code: string) {
  const c = await prisma.coupon.findUnique({ where: { code: code.trim().toUpperCase() } });
  return c ? { id: c.id, code: c.code, ...couponLike(c) } : null;
}

/** ক্যাটাগরির পুরো পথ (নিজে + সব উপরের) — কুপনে মূল ক্যাটাগরি দিলে উপ-ক্যাটাগরিও ধরে */
async function categoryPaths() {
  const cats = await prisma.category.findMany({ select: { id: true, parentId: true } });
  const parent = new Map(cats.map((c) => [c.id, c.parentId]));
  return (id: string | null) => {
    const out: string[] = [];
    let cur = id;
    for (let i = 0; cur && i < 10; i++) {
      out.push(cur);
      cur = parent.get(cur) ?? null;
    }
    return out;
  };
}

/** কার্টের লাইন → কুপন মেলানোর লাইন (ক্যাটাগরি আর নিয়মিত দামসহ) */
export async function offerLines(
  lines: Pick<CartLine, "productId" | "variantId" | "price" | "quantity">[],
) {
  if (!lines.length) return [];
  const [path, variants] = await Promise.all([
    categoryPaths(),
    prisma.productVariant.findMany({
      where: { id: { in: lines.map((l) => l.variantId) } },
      select: {
        id: true,
        price: true,
        product: { select: { categoryId: true, basePrice: true } },
      },
    }),
  ]);
  const byId = new Map(variants.map((v) => [v.id, v]));
  return lines.map((l): OfferLine => {
    const v = byId.get(l.variantId);
    return {
      productId: l.productId,
      categoryPath: path(v?.product.categoryId ?? null),
      price: l.price,
      regular: v ? Math.max(regularPrice(v, v.product), l.price) : l.price,
      quantity: l.quantity,
    };
  });
}

/** এই নম্বরে আগে কতবার এই কুপন, আর আগে কোনো (বাতিল নয়) অর্ডার আছে কিনা */
export async function couponUsage(couponId: string, phone: string | null, userId: string | null) {
  if (!phone && !userId) return undefined;
  const who = [...(phone ? [{ customerPhone: phone }] : []), ...(userId ? [{ userId }] : [])];
  const [byCustomer, prior] = await Promise.all([
    prisma.order.count({ where: { couponId, status: { not: "CANCELLED" }, OR: who } }),
    prisma.order.count({ where: { status: { not: "CANCELLED" }, OR: who } }),
  ]);
  return { byCustomer, hasPriorOrder: prior > 0 };
}

export type Quote = {
  subtotal: number;
  delivery: number;
  discount: number;
  total: number;
  freeDelivery: boolean;
  couponId: string | null;
  couponDiscount: number;
  autoDiscount: number;
  autoLabel: string | null;
  // কুপনের চেয়ে কোড ছাড়া অফার বড় হলে কুপন লাগেনি
  couponBeaten: boolean;
};

/**
 * চেকআউটের আসল হিসাব (সার্ভারে) — কুপন আর কোড ছাড়া অফারের মধ্যে বড় ছাড়টা, ফ্রি ডেলিভারি আলাদা।
 * কুপন না খাটলে error।
 */
export async function quoteCheckout(opts: {
  lines: CartLine[];
  deliveryCharge: number;
  code?: string | null;
  phone?: string | null;
  userId?: string | null;
}): Promise<{ ok: true; quote: Quote } | { ok: false; error: string }> {
  const subtotal = opts.lines.reduce((s, l) => s + l.price * l.quantity, 0);
  const auto = autoOfferFor(subtotal, await getAutoOffers());
  let couponId: string | null = null;
  let couponDiscount = 0;
  let couponFree = false;
  if (opts.code?.trim()) {
    const c = await findCoupon(opts.code);
    const usage = c ? await couponUsage(c.id, opts.phone ?? null, opts.userId ?? null) : undefined;
    const r = evaluateCoupon(c, subtotal, new Date(), await offerLines(opts.lines), usage);
    if (!r.ok) return { ok: false, error: r.error };
    couponId = c!.id;
    couponDiscount = r.discount;
    couponFree = r.freeDelivery;
  }
  const discount = Math.max(couponDiscount, auto.discount);
  const freeDelivery = couponFree || auto.freeDelivery;
  const t = computeTotals(subtotal, freeDelivery ? 0 : opts.deliveryCharge, discount);
  return {
    ok: true,
    quote: {
      ...t,
      freeDelivery,
      couponId,
      couponDiscount,
      autoDiscount: auto.discount,
      autoLabel: auto.label,
      couponBeaten: !!couponId && !couponFree && auto.discount > couponDiscount,
    },
  };
}

export type PublicCoupon = {
  code: string;
  summary: string;
  note: string | null;
  expiresAt: string | null;
};

const liveWhere = (now: Date) => ({
  isActive: true,
  isPublic: true,
  AND: [
    { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
    { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
  ],
});

async function livePublicCoupons() {
  const rows = await prisma.coupon.findMany({
    where: liveWhere(new Date()),
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return rows
    .filter((c) => c.maxUses === null || c.usedCount < c.maxUses)
    .map((c) => ({ id: c.id, code: c.code, note: c.note, ...couponLike(c) }));
}

/** পণ্যের পাতায় — এই পণ্যে চলে এমন পাবলিক কুপন */
export async function publicCouponsForProduct(p: {
  id: string;
  categoryId: string | null;
  price: number;
  regular: number;
}): Promise<PublicCoupon[]> {
  const [coupons, path] = await Promise.all([livePublicCoupons(), categoryPaths()]);
  const line: OfferLine = {
    productId: p.id,
    categoryPath: path(p.categoryId),
    price: p.price,
    regular: p.regular,
    quantity: 1,
  };
  return coupons
    .filter((c) => lineEligible(c, line))
    .map((c) => ({
      code: c.code,
      summary: couponSummary(c),
      note: c.note,
      expiresAt: c.expiresAt?.toISOString() ?? null,
    }));
}

/** চেকআউটে — পাবলিক কুপনগুলো, কোনটা এখনই চলে আর কোনটা কেন চলে না */
export async function publicCouponsForCart(
  lines: CartLine[],
  phone?: string | null,
  userId?: string | null,
) {
  const coupons = await livePublicCoupons();
  if (!coupons.length) return [];
  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  const ol = await offerLines(lines);
  const out = [];
  for (const c of coupons) {
    const usage = await couponUsage(c.id, phone ?? null, userId ?? null);
    const r = evaluateCoupon(c, subtotal, new Date(), ol, usage);
    out.push({
      code: c.code,
      summary: couponSummary(c),
      note: c.note,
      ok: r.ok,
      reason: r.ok ? null : r.error,
      saves: r.ok ? (r.freeDelivery ? null : r.discount) : null,
      freeDelivery: r.ok && r.freeDelivery,
    });
  }
  // যেগুলো চলে আগে, বেশি ছাড় আগে
  return out.sort((a, b) => Number(b.ok) - Number(a.ok) || (b.saves ?? 0) - (a.saves ?? 0));
}

// ───────────── ফ্ল্যাশ সেল ─────────────

type Snapshot = Record<
  string,
  { salePrice: string | null; variants: Record<string, string | null> }
>;

// আগে থেকে সেলে কম দাম থাকলে সেটাই থাকে — ফ্ল্যাশ সেলে দাম কখনো বাড়ে না
const flashPrice = (regular: number, type: string, value: number, current?: number | null) =>
  Math.min(
    Math.max(0, type === "PERCENT" ? Math.round(regular * (1 - value / 100)) : regular - value),
    current ?? Infinity,
  );

/** পণ্যের দামের রেঞ্জ আবার হিসাব (তালিকা/ফিল্টারের জন্য) */
async function syncPriceRange(productId: string) {
  const p = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      basePrice: true,
      salePrice: true,
      variants: { where: { isActive: true }, select: { price: true, salePrice: true } },
    },
  });
  if (!p || !p.variants.length) return;
  const prices = p.variants.map((v) => {
    const s = v.salePrice ?? v.price ?? p.salePrice ?? p.basePrice;
    return Number(s);
  });
  await prisma.product.update({
    where: { id: productId },
    data: {
      minPrice: Math.min(...prices).toFixed(2),
      maxPrice: Math.max(...prices).toFixed(2),
    },
  });
}

async function startSale(sale: {
  id: string;
  endsAt: Date;
  type: string;
  value: unknown;
  productIds: string[];
}) {
  // অন্য সেল চলছে এমন পণ্য বাদ
  const products = await prisma.product.findMany({
    where: { id: { in: sale.productIds }, flashSaleId: null },
    select: {
      id: true,
      basePrice: true,
      salePrice: true,
      variants: { select: { id: true, price: true, salePrice: true } },
    },
  });
  const snap: Snapshot = {};
  const value = Number(sale.value);
  for (const p of products) {
    snap[p.id] = {
      salePrice: p.salePrice?.toString() ?? null,
      variants: Object.fromEntries(p.variants.map((v) => [v.id, v.salePrice?.toString() ?? null])),
    };
    await prisma.$transaction([
      prisma.product.update({
        where: { id: p.id },
        data: {
          salePrice: flashPrice(
            Number(p.basePrice),
            sale.type,
            value,
            p.salePrice === null ? null : Number(p.salePrice),
          ).toFixed(2),
          flashSaleId: sale.id,
          flashEndsAt: sale.endsAt,
        },
      }),
      ...p.variants.map((v) =>
        prisma.productVariant.update({
          where: { id: v.id },
          data: {
            salePrice: flashPrice(
              Number(v.price ?? p.basePrice),
              sale.type,
              value,
              // ভ্যারিয়েন্টের নিজের দাম না থাকলে পণ্যের সেল দামই চলত
              v.salePrice !== null
                ? Number(v.salePrice)
                : v.price === null && p.salePrice !== null
                  ? Number(p.salePrice)
                  : null,
            ).toFixed(2),
          },
        }),
      ),
    ]);
    await syncPriceRange(p.id);
  }
  await prisma.flashSale.update({
    where: { id: sale.id },
    data: { status: "ACTIVE", snapshot: snap },
  });
  return products.length;
}

async function endSale(sale: { id: string; snapshot: unknown }, status: "ENDED" | "CANCELLED") {
  const snap = (sale.snapshot ?? {}) as Snapshot;
  for (const [productId, s] of Object.entries(snap)) {
    const still = await prisma.product.findFirst({
      where: { id: productId, flashSaleId: sale.id },
    });
    if (!still) continue;
    await prisma.$transaction([
      prisma.product.update({
        where: { id: productId },
        data: { salePrice: s.salePrice, flashSaleId: null, flashEndsAt: null },
      }),
      ...Object.entries(s.variants).map(([id, sp]) =>
        prisma.productVariant.updateMany({ where: { id }, data: { salePrice: sp } }),
      ),
    ]);
    await syncPriceRange(productId);
  }
  await prisma.flashSale.update({ where: { id: sale.id }, data: { status } });
}

/**
 * সময়মতো সেল চালু/বন্ধ — ক্রন (প্রতি ১৫ মিনিট), চেকআউট আর দোকানের পাতা খোলার সময় ডাকে।
 * কাজ না থাকলে একটা ছোট কোয়েরি মাত্র।
 */
export async function settleFlashSales(now = new Date()) {
  const due = await prisma.flashSale.findMany({
    where: {
      OR: [
        { status: "SCHEDULED", startsAt: { lte: now } },
        { status: "ACTIVE", endsAt: { lte: now } },
      ],
    },
    orderBy: { startsAt: "asc" },
    take: 20,
  });
  if (!due.length) return { started: 0, ended: 0 };
  let started = 0;
  let ended = 0;
  for (const s of due) {
    // দুটো অনুরোধ একসাথে এলে একজনই করবে
    if (s.status === "ACTIVE" || s.endsAt <= now) {
      const claim = await prisma.flashSale.updateMany({
        where: { id: s.id, status: s.status },
        data: { status: "ENDING" },
      });
      if (!claim.count) continue;
      if (s.status === "SCHEDULED")
        await prisma.flashSale.update({ where: { id: s.id }, data: { status: "ENDED" } });
      else await endSale(s, "ENDED");
      ended++;
    } else {
      const claim = await prisma.flashSale.updateMany({
        where: { id: s.id, status: "SCHEDULED" },
        data: { status: "STARTING" },
      });
      if (!claim.count) continue;
      await startSale(s);
      started++;
    }
  }
  try {
    revalidateTag("catalog", { expire: 0 });
  } catch {}
  return { started, ended };
}

export async function cancelFlashSale(id: string) {
  const s = await prisma.flashSale.findUnique({ where: { id } });
  if (!s || s.status === "ENDED" || s.status === "CANCELLED") return false;
  if (s.status === "ACTIVE") await endSale(s, "CANCELLED");
  else await prisma.flashSale.update({ where: { id }, data: { status: "CANCELLED" } });
  try {
    revalidateTag("catalog", { expire: 0 });
  } catch {}
  return true;
}

/** হোমের "ফ্ল্যাশ সেল" সারির জন্য — এখন চলা সেল (সবচেয়ে আগে শেষ হওয়াটা) */
export async function activeFlashSale() {
  return prisma.flashSale.findFirst({
    where: { status: "ACTIVE", endsAt: { gt: new Date() } },
    orderBy: { endsAt: "asc" },
    select: { id: true, name: true, endsAt: true },
  });
}
