import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

// রিপোর্টের সব হিসাব — বাংলাদেশ সময় (UTC+6) ধরে দিন ভাগ করা হয়

const DAY = 24 * 3600 * 1000;
const BD = 6 * 3600 * 1000;

export const RANGES = [
  { value: "7", label: "৭ দিন" },
  { value: "30", label: "৩০ দিন" },
  { value: "90", label: "৯০ দিন" },
  { value: "365", label: "১ বছর" },
] as const;
export type RangeValue = (typeof RANGES)[number]["value"];

export function parseRange(v: unknown): RangeValue {
  return RANGES.some((r) => r.value === v) ? (v as RangeValue) : "30";
}

/** আজকের দিনসহ পেছনের n দিনের শুরু (বাংলাদেশ সময়ের রাত ১২টা) */
export function rangeStart(days: number, now = Date.now()) {
  const today = Math.floor((now + BD) / DAY) * DAY - BD;
  return new Date(today - (days - 1) * DAY);
}

const n = (v: unknown) => Number(v ?? 0);
const prismaRawCategory = Prisma.sql`COALESCE(c."nameBn", c.name)`;
const prismaRawBrand = Prisma.sql`b.name`;

// ---------- বিক্রি ----------
export type SalesDay = {
  day: string; // YYYY-MM-DD (ঢাকা)
  orders: number;
  sales: number; // বাতিল/ফেরত বাদে
  delivered: number;
  cancelled: number;
  returned: number;
};

export async function salesReport(from: Date) {
  const rows = await prisma.$queryRaw<
    {
      day: string;
      orders: bigint;
      sales: unknown;
      delivered: unknown;
      cancelled: bigint;
      returned: bigint;
    }[]
  >`
    SELECT to_char("createdAt" + interval '6 hours', 'YYYY-MM-DD') AS day,
           COUNT(*) AS orders,
           COALESCE(SUM(total) FILTER (WHERE status NOT IN ('CANCELLED','RETURN_PENDING','RETURNED')), 0) AS sales,
           COALESCE(SUM(total) FILTER (WHERE status = 'DELIVERED'), 0) AS delivered,
           COUNT(*) FILTER (WHERE status = 'CANCELLED') AS cancelled,
           COUNT(*) FILTER (WHERE status IN ('RETURN_PENDING','RETURNED')) AS returned
    FROM "Order"
    WHERE "createdAt" >= ${from}
    GROUP BY 1
    ORDER BY 1 DESC`;
  const days: SalesDay[] = rows.map((r) => ({
    day: r.day,
    orders: n(r.orders),
    sales: n(r.sales),
    delivered: n(r.delivered),
    cancelled: n(r.cancelled),
    returned: n(r.returned),
  }));
  const bySource = await prisma.order.groupBy({
    by: ["source"],
    where: {
      createdAt: { gte: from },
      status: { notIn: ["CANCELLED", "RETURN_PENDING", "RETURNED"] },
    },
    _count: true,
    _sum: { total: true },
  });
  return {
    days,
    bySource: bySource.map((s) => ({
      source: s.source,
      orders: s._count,
      sales: n(s._sum.total),
    })),
  };
}

// ---------- পণ্য ----------
export type ProductPerf = {
  key: string;
  productId: string | null;
  name: string;
  sold: number; // ডেলিভারি হয়েছে
  returned: number;
  cancelled: number;
  inProgress: number;
  revenue: number; // ডেলিভারি হওয়া টাকার পরিমাণ
  successRate: number | null; // ডেলিভারি ÷ (ডেলিভারি + ফেরত), %
};

export async function productReport(from: Date): Promise<ProductPerf[]> {
  const rows = await prisma.$queryRaw<
    {
      key: string;
      productId: string | null;
      name: string;
      sold: bigint;
      returned: bigint;
      cancelled: bigint;
      progress: bigint;
      revenue: unknown;
    }[]
  >`
    SELECT COALESCE(v."productId", 'n:' || i."productName") AS key,
           MAX(v."productId") AS "productId",
           MAX(i."productName") AS name,
           COALESCE(SUM(i.quantity) FILTER (WHERE o.status = 'DELIVERED'), 0) AS sold,
           COALESCE(SUM(i.quantity) FILTER (WHERE o.status IN ('RETURN_PENDING','RETURNED')), 0) AS returned,
           COALESCE(SUM(i.quantity) FILTER (WHERE o.status = 'CANCELLED'), 0) AS cancelled,
           COALESCE(SUM(i.quantity) FILTER (WHERE o.status IN ('PENDING','ON_HOLD','CONFIRMED','PROCESSING','SHIPPED')), 0) AS progress,
           COALESCE(SUM(i.quantity * i."unitPrice") FILTER (WHERE o.status = 'DELIVERED'), 0) AS revenue
    FROM "OrderItem" i
    JOIN "Order" o ON o.id = i."orderId"
    LEFT JOIN "ProductVariant" v ON v.id = i."variantId"
    WHERE o."createdAt" >= ${from}
    GROUP BY 1
    ORDER BY sold DESC, progress DESC, name ASC
    LIMIT 200`;
  return rows.map((r) => {
    const sold = n(r.sold);
    const returned = n(r.returned);
    return {
      key: r.key,
      productId: r.productId,
      name: r.name,
      sold,
      returned,
      cancelled: n(r.cancelled),
      inProgress: n(r.progress),
      revenue: n(r.revenue),
      successRate: sold + returned > 0 ? Math.round((sold / (sold + returned)) * 100) : null,
    };
  });
}

// ---------- স্টক ----------
export type StockGroup = {
  name: string;
  products: number;
  variants: number;
  outOfStock: number;
  stock: number;
  value: number; // বিক্রয়মূল্যে স্টকের দাম
  costValue: number; // কেনা দামে (যেগুলোর জানা)
  noCost: number; // কেনা দাম নেই এমন পিস
};

export async function stockReport(by: "category" | "brand") {
  const rows = await prisma.$queryRaw<
    {
      name: string | null;
      products: bigint;
      variants: bigint;
      out: bigint;
      stock: bigint | null;
      value: unknown;
      cost: unknown;
      nocost: bigint | null;
    }[]
  >`
    SELECT ${by === "category" ? prismaRawCategory : prismaRawBrand} AS name,
           COUNT(DISTINCT p.id) AS products,
           COUNT(v.id) AS variants,
           COUNT(v.id) FILTER (WHERE v.stock <= 0) AS out,
           COALESCE(SUM(GREATEST(v.stock, 0)), 0) AS stock,
           COALESCE(SUM(GREATEST(v.stock, 0) * COALESCE(v."salePrice", v.price, p."salePrice", p."basePrice")), 0) AS value,
           COALESCE(SUM(GREATEST(v.stock, 0) * v."costPrice"), 0) AS cost,
           COALESCE(SUM(GREATEST(v.stock, 0)) FILTER (WHERE v."costPrice" IS NULL), 0) AS nocost
    FROM "ProductVariant" v
    JOIN "Product" p ON p.id = v."productId"
    LEFT JOIN "Category" c ON c.id = p."categoryId"
    LEFT JOIN "Brand" b ON b.id = p."brandId"
    WHERE p."isActive" = true AND v."isActive" = true
    GROUP BY 1
    ORDER BY value DESC`;
  const groups: StockGroup[] = rows.map((r) => ({
    name: r.name ?? "ব্র্যান্ড ছাড়া",
    products: n(r.products),
    variants: n(r.variants),
    outOfStock: n(r.out),
    stock: n(r.stock),
    value: n(r.value),
    costValue: n(r.cost),
    noCost: n(r.nocost),
  }));
  return {
    groups,
    total: groups.reduce(
      (t, g) => ({
        products: t.products + g.products,
        variants: t.variants + g.variants,
        outOfStock: t.outOfStock + g.outOfStock,
        stock: t.stock + g.stock,
        value: t.value + g.value,
        costValue: t.costValue + g.costValue,
        noCost: t.noCost + g.noCost,
      }),
      { products: 0, variants: 0, outOfStock: 0, stock: 0, value: 0, costValue: 0, noCost: 0 },
    ),
  };
}

// ---------- ভ্যারিয়েন্ট ধরে স্টকের পরামর্শ ----------
export type StockLine = {
  variantId: string;
  productId: string;
  name: string;
  label: string | null;
  sku: string;
  stock: number;
  lowAt: number;
  sold30: number;
  daysLeft: number | null; // বিক্রি না থাকলে null
  suggest: number; // ৩০ দিন চলার মতো আনতে কত লাগবে
  lastSale: Date | null;
  costValue: number | null;
};

const SALE_DAYS = 30;
const COVER_DAYS = 30;
export const DEAD_DAYS = 60;

/** কম/শেষ স্টক, কতদিন চলবে আর কত আনতে হবে, আর অনেকদিন বিক্রি নেই এমন মাল */
export async function stockInsights(now = Date.now()) {
  const since = new Date(now - SALE_DAYS * 864e5);
  const rows = await prisma.$queryRaw<
    {
      id: string;
      productId: string;
      name: string;
      label: string | null;
      sku: string;
      stock: number;
      lowAt: number | null;
      cost: unknown;
      sold: bigint | null;
      lastSale: Date | null;
      created: Date;
    }[]
  >`
    SELECT v.id, p.id AS "productId", p.name, v.label, v.sku, v.stock, v."lowStockAt" AS "lowAt",
           v."costPrice" AS cost, p."createdAt" AS created,
           (SELECT SUM(i.quantity) FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId"
             WHERE i."variantId" = v.id AND o."createdAt" >= ${since}
               AND o.status NOT IN ('CANCELLED', 'RETURN_PENDING', 'RETURNED')) AS sold,
           (SELECT MAX(o."createdAt") FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId"
             WHERE i."variantId" = v.id AND o.status <> 'CANCELLED') AS "lastSale"
    FROM "ProductVariant" v JOIN "Product" p ON p.id = v."productId"
    WHERE p."isActive" = true AND v."isActive" = true`;
  const lines: (StockLine & { created: Date })[] = rows.map((r) => {
    const sold30 = n(r.sold);
    const rate = sold30 / SALE_DAYS;
    const stock = Math.max(0, r.stock);
    return {
      variantId: r.id,
      productId: r.productId,
      name: r.name,
      label: r.label,
      sku: r.sku,
      stock,
      lowAt: r.lowAt ?? 5,
      sold30,
      daysLeft: rate > 0 ? Math.floor(stock / rate) : null,
      suggest: rate > 0 ? Math.max(0, Math.ceil(rate * COVER_DAYS) - stock) : 0,
      lastSale: r.lastSale,
      costValue: r.cost === null ? null : stock * n(r.cost),
      created: r.created,
    };
  });
  const deadBefore = now - DEAD_DAYS * 864e5;
  return {
    // শেষ — আগে যেগুলো বেশি বিক্রি হয়
    out: lines.filter((l) => l.stock === 0).sort((a, b) => b.sold30 - a.sold30),
    // কম — সীমার নিচে, অথবা দুই সপ্তাহের কম চলবে
    low: lines
      .filter(
        (l) => l.stock > 0 && (l.stock <= l.lowAt || (l.daysLeft !== null && l.daysLeft < 14)),
      )
      .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999) || a.stock - b.stock),
    // অনেকদিন বিক্রি নেই — পণ্যটা অন্তত ৬০ দিন পুরনো
    dead: lines
      .filter(
        (l) =>
          l.stock > 0 &&
          l.created.getTime() < deadBefore &&
          (!l.lastSale || l.lastSale.getTime() < deadBefore),
      )
      .sort((a, b) => (b.costValue ?? 0) - (a.costValue ?? 0) || b.stock - a.stock),
  };
}

// ---------- কুরিয়ার ----------
export type CourierRow = {
  courier: string;
  booked: number;
  delivered: number;
  returned: number;
  inTransit: number;
  cancelled: number;
  codCollected: number; // ডেলিভারি হয়েছে — কুরিয়ার থেকে পাওনা/পাওয়া
  codPending: number; // পথে আছে — এখনো আদায় হয়নি
  successRate: number | null;
};

export async function courierReport(from: Date): Promise<CourierRow[]> {
  const rows = await prisma.$queryRaw<
    {
      courier: string;
      booked: bigint;
      delivered: bigint;
      returned: bigint;
      transit: bigint;
      cancelled: bigint;
      collected: unknown;
      pending: unknown;
    }[]
  >`
    SELECT COALESCE("courierName", 'manual') AS courier,
           COUNT(*) AS booked,
           COUNT(*) FILTER (WHERE status = 'DELIVERED') AS delivered,
           COUNT(*) FILTER (WHERE status IN ('RETURN_PENDING','RETURNED')) AS returned,
           COUNT(*) FILTER (WHERE status = 'SHIPPED') AS transit,
           COUNT(*) FILTER (WHERE status = 'CANCELLED') AS cancelled,
           COALESCE(SUM(GREATEST(total - "advancePaid", 0)) FILTER (WHERE status = 'DELIVERED'), 0) AS collected,
           COALESCE(SUM(GREATEST(total - "advancePaid", 0)) FILTER (WHERE status = 'SHIPPED'), 0) AS pending
    FROM "Order"
    WHERE "createdAt" >= ${from}
      AND ("courierConsignmentId" IS NOT NULL OR status IN ('SHIPPED','DELIVERED','RETURN_PENDING','RETURNED'))
    GROUP BY 1
    ORDER BY booked DESC`;
  return rows.map((r) => {
    const delivered = n(r.delivered);
    const returned = n(r.returned);
    return {
      courier: r.courier,
      booked: n(r.booked),
      delivered,
      returned,
      inTransit: n(r.transit),
      cancelled: n(r.cancelled),
      codCollected: n(r.collected),
      codPending: n(r.pending),
      successRate:
        delivered + returned > 0 ? Math.round((delivered / (delivered + returned)) * 100) : null,
    };
  });
}

export const SOURCE_LABEL: Record<string, string> = {
  WEBSITE: "ওয়েবসাইট",
  FACEBOOK: "ফেসবুক",
  MESSENGER: "মেসেঞ্জার",
  WHATSAPP: "WhatsApp",
  PHONE: "ফোন",
  INSTAGRAM: "ইনস্টাগ্রাম",
  TIKTOK: "টিকটক",
  OTHER: "অন্যান্য",
};

// ---------- বিজ্ঞাপন / উৎস ----------
export type AdsRow = {
  source: string; // utmSource, না থাকলে "direct"
  medium: string | null;
  campaign: string | null;
  orders: number;
  revenue: number; // বাতিল ছাড়া
  delivered: number;
  deliveredRevenue: number;
  returned: number;
  cancelled: number;
  successRate: number | null;
};

/** ওয়েবসাইটের অর্ডার — কোন বিজ্ঞাপন/লিংক থেকে এসেছে (শেষ বিজ্ঞাপন-ক্লিক) */
export async function adsReport(from: Date): Promise<AdsRow[]> {
  const rows = await prisma.$queryRaw<
    {
      source: string;
      medium: string | null;
      campaign: string | null;
      orders: bigint;
      revenue: unknown;
      delivered: bigint;
      dRevenue: unknown;
      returned: bigint;
      cancelled: bigint;
    }[]
  >`
    SELECT COALESCE(LOWER("utmSource"), 'direct') AS source,
           MAX("utmMedium") AS medium,
           "utmCampaign" AS campaign,
           COUNT(*) AS orders,
           COALESCE(SUM(total) FILTER (WHERE status <> 'CANCELLED'), 0) AS revenue,
           COUNT(*) FILTER (WHERE status = 'DELIVERED') AS delivered,
           COALESCE(SUM(total) FILTER (WHERE status = 'DELIVERED'), 0) AS "dRevenue",
           COUNT(*) FILTER (WHERE status IN ('RETURN_PENDING','RETURNED')) AS returned,
           COUNT(*) FILTER (WHERE status = 'CANCELLED') AS cancelled
    FROM "Order"
    WHERE "createdAt" >= ${from} AND source = 'WEBSITE'
    GROUP BY 1, 3
    ORDER BY orders DESC
    LIMIT 100`;
  return rows.map((r) => {
    const delivered = n(r.delivered);
    const returned = n(r.returned);
    return {
      source: r.source,
      medium: r.medium,
      campaign: r.campaign,
      orders: n(r.orders),
      revenue: n(r.revenue),
      delivered,
      deliveredRevenue: n(r.dRevenue),
      returned,
      cancelled: n(r.cancelled),
      successRate:
        delivered + returned > 0 ? Math.round((delivered / (delivered + returned)) * 100) : null,
    };
  });
}

const AD_SOURCE: Record<string, string> = {
  direct: "সরাসরি / অজানা",
  facebook: "ফেসবুক",
  fb: "ফেসবুক",
  instagram: "ইনস্টাগ্রাম",
  ig: "ইনস্টাগ্রাম",
  tiktok: "টিকটক",
  google: "গুগল",
  youtube: "ইউটিউব",
  messenger: "মেসেঞ্জার",
  whatsapp: "WhatsApp",
  sms: "SMS",
  recovery: "রিকভারি SMS",
};
export const adSourceLabel = (s: string) => AD_SOURCE[s.toLowerCase()] ?? s;
export const isPaidMedium = (m: string | null) =>
  !!m && /^(paid|cpc|ppc|cpm|ads?|paid_social|paidsocial)$/i.test(m);
