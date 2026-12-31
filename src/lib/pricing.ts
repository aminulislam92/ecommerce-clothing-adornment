// দাম ও মোট হিসাব — ক্লায়েন্ট (চেকআউট পেজে দেখানো) ও সার্ভার (অর্ডার সেভ) দুই জায়গায় একই নিয়ম।
// আসল টাকার হিসাব সবসময় সার্ভারে আবার হয়; ক্লায়েন্টের পাঠানো দাম কখনো বিশ্বাস করা হয় না।

export type Zone = "INSIDE_DHAKA" | "SUB_DHAKA" | "OUTSIDE_DHAKA";

export const ZONE_LABEL: Record<Zone, string> = {
  INSIDE_DHAKA: "ঢাকা সিটির ভেতরে",
  SUB_DHAKA: "ঢাকার আশেপাশে",
  OUTSIDE_DHAKA: "ঢাকার বাইরে",
};

export type DeliveryRates = {
  deliveryInsideDhaka: number;
  deliverySubDhaka: number;
  deliveryOutsideDhaka: number;
};

export function deliveryChargeFor(zone: Zone, rates: DeliveryRates) {
  if (zone === "INSIDE_DHAKA") return rates.deliveryInsideDhaka;
  if (zone === "SUB_DHAKA") return rates.deliverySubDhaka;
  return rates.deliveryOutsideDhaka;
}

type Money = number | string | { toString(): string } | null | undefined;
const num = (v: Money) => (v === null || v === undefined ? null : Number(v));

/**
 * বিক্রয়মূল্য: ভ্যারিয়েন্টের সেল দাম → ভ্যারিয়েন্টের দাম → পণ্যের সেল প্রাইস → পণ্যের মূল দাম।
 * ভ্যারিয়েন্টের নিজের দাম থাকলে পণ্যের সেল প্রাইস তাতে খাটে না।
 */
export function unitPrice(
  variant: { price: Money; salePrice?: Money },
  product: { basePrice: Money; salePrice: Money },
): number {
  const vSale = num(variant.salePrice);
  if (vSale !== null) return vSale;
  const vPrice = num(variant.price);
  if (vPrice !== null) return vPrice;
  return num(product.salePrice) ?? num(product.basePrice) ?? 0;
}

/** কাটা দাগের আসল দাম — বিক্রয়মূল্যের চেয়ে বেশি হলে তবেই দেখানো হয় */
export function regularPrice(variant: { price: Money }, product: { basePrice: Money }): number {
  return num(variant.price) ?? num(product.basePrice) ?? 0;
}

export type CouponLike = {
  type: "PERCENT" | "FIXED" | "FREE_DELIVERY";
  value: number;
  minOrder: number;
  maxUses: number | null;
  usedCount: number;
  expiresAt: Date | null;
  isActive: boolean;
  startsAt?: Date | null;
  maxDiscount?: number | null;
  perCustomer?: number | null;
  firstOrderOnly?: boolean;
  scope?: "ALL" | "INCLUDE" | "EXCLUDE";
  categoryIds?: string[];
  productIds?: string[];
  allowSaleItems?: boolean;
};

/** কুপন মেলানোর জন্য কার্টের লাইন — ক্যাটাগরির পুরো পথ (মূল থেকে) আর নিয়মিত দাম সহ */
export type OfferLine = {
  productId: string;
  categoryPath: string[];
  price: number;
  regular: number;
  quantity: number;
};

export type CouponCheck =
  | { ok: true; discount: number; freeDelivery: boolean; eligibleSubtotal: number }
  | { ok: false; error: string; remaining?: number };

const bdt = (n: number) => `৳${Math.round(n).toLocaleString("bn-BD")}`;

/** লাইনটা কুপনের আওতায় কিনা (ক্যাটাগরি/পণ্য, সেলের পণ্য) */
export function lineEligible(c: CouponLike, l: OfferLine) {
  if (c.allowSaleItems === false && l.price < l.regular) return false;
  const scope = c.scope ?? "ALL";
  if (scope === "ALL") return true;
  const hit =
    (c.productIds ?? []).includes(l.productId) ||
    l.categoryPath.some((id) => (c.categoryIds ?? []).includes(id));
  return scope === "INCLUDE" ? hit : !hit;
}

/**
 * কুপন খাটে কিনা আর কত টাকা ছাড় — না খাটলে কারণসহ।
 * usage: এই কাস্টমার (নম্বর) আগে কতবার এই কুপন নিয়েছেন, আগে কোনো অর্ডার আছে কিনা — নম্বর জানা না থাকলে বাদ।
 */
export function evaluateCoupon(
  coupon: CouponLike | null,
  subtotal: number,
  now: Date,
  lines?: OfferLine[],
  usage?: { byCustomer: number; hasPriorOrder: boolean },
): CouponCheck {
  if (!coupon || !coupon.isActive) return { ok: false, error: "এই কুপন কোড সঠিক নয়" };
  if (coupon.startsAt && coupon.startsAt > now) return { ok: false, error: "এই কুপন এখনো চালু হয়নি" };
  if (coupon.expiresAt && coupon.expiresAt < now) return { ok: false, error: "কুপনের মেয়াদ শেষ" };
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses)
    return { ok: false, error: "কুপনটি আর ব্যবহার করা যাবে না" };
  if (usage) {
    if (coupon.firstOrderOnly && usage.hasPriorOrder)
      return { ok: false, error: "এই কুপন শুধু প্রথম অর্ডারে চলে" };
    if (coupon.perCustomer && usage.byCustomer >= coupon.perCustomer)
      return {
        ok: false,
        error:
          coupon.perCustomer === 1
            ? "এই কুপন আপনি আগে ব্যবহার করেছেন"
            : `এই কুপন একজন ${coupon.perCustomer.toLocaleString("bn-BD")} বার ব্যবহার করতে পারেন`,
      };
  }
  // যে পণ্যগুলোতে কুপন খাটে, শুধু সেগুলোর দাম
  const eligible = lines
    ? lines.filter((l) => lineEligible(coupon, l)).reduce((s, l) => s + l.price * l.quantity, 0)
    : subtotal;
  if (lines && eligible <= 0)
    return {
      ok: false,
      error:
        coupon.allowSaleItems === false && lines.some((l) => l.price < l.regular)
          ? "সেলের পণ্যে এই কুপন চলে না"
          : "কার্টের পণ্যে এই কুপন চলে না",
    };
  if (subtotal < coupon.minOrder)
    return {
      ok: false,
      error: `কমপক্ষে ${bdt(coupon.minOrder)} টাকার কেনাকাটায় কুপন চলবে — আর ${bdt(coupon.minOrder - subtotal)}`,
      remaining: coupon.minOrder - subtotal,
    };
  if (coupon.type === "FREE_DELIVERY")
    return { ok: true, discount: 0, freeDelivery: true, eligibleSubtotal: eligible };
  let raw = coupon.type === "PERCENT" ? Math.round((eligible * coupon.value) / 100) : coupon.value;
  if (coupon.type === "PERCENT" && coupon.maxDiscount) raw = Math.min(raw, coupon.maxDiscount);
  return {
    ok: true,
    discount: Math.min(raw, eligible),
    freeDelivery: false,
    eligibleSubtotal: eligible,
  };
}

/** কুপনের এক লাইনের বর্ণনা — "২০% ছাড় (সর্বোচ্চ ৳৩০০)", "ফ্রি ডেলিভারি" */
export function couponSummary(c: Pick<CouponLike, "type" | "value" | "maxDiscount" | "minOrder">) {
  const what =
    c.type === "FREE_DELIVERY"
      ? "ফ্রি ডেলিভারি"
      : c.type === "PERCENT"
        ? `${c.value.toLocaleString("bn-BD")}% ছাড়${c.maxDiscount ? ` (সর্বোচ্চ ${bdt(c.maxDiscount)})` : ""}`
        : `${bdt(c.value)} ছাড়`;
  return c.minOrder > 0 ? `${what} — ${bdt(c.minOrder)}+ কেনাকাটায়` : what;
}

// ── কোড ছাড়া অফার ──

export type AutoTier = {
  min: number;
  type: "PERCENT" | "FIXED";
  value: number;
  maxDiscount?: number | null;
};
export type AutoOffers = { freeDeliveryMin: number | null; tiers: AutoTier[] };

const tierAmount = (t: AutoTier, subtotal: number) => {
  let d = t.type === "PERCENT" ? Math.round((subtotal * t.value) / 100) : t.value;
  if (t.type === "PERCENT" && t.maxDiscount) d = Math.min(d, t.maxDiscount);
  return Math.min(d, subtotal);
};
const tierLabel = (t: AutoTier) =>
  t.type === "PERCENT" ? `${t.value.toLocaleString("bn-BD")}% ছাড়` : `${bdt(t.value)} ছাড়`;

/**
 * নির্দিষ্ট টাকার বেশি কিনলে নিজে থেকে ছাড় / ফ্রি ডেলিভারি — আর পরের ধাপে যেতে কত বাকি।
 * কুপন থাকলে দুটোর মধ্যে বেশি ছাড়টা লাগে (একসাথে নয়); ফ্রি ডেলিভারি আলাদা, সবসময়।
 */
export function autoOfferFor(subtotal: number, o: AutoOffers | null) {
  const empty = {
    discount: 0,
    label: null as string | null,
    freeDelivery: false,
    nudges: [] as string[],
  };
  if (!o) return empty;
  const tiers = [...o.tiers].filter((t) => t.min > 0 && t.value > 0).sort((a, b) => a.min - b.min);
  const got = tiers.filter((t) => subtotal >= t.min);
  const best = got.reduce<AutoTier | null>(
    (b, t) => (!b || tierAmount(t, subtotal) > tierAmount(b, subtotal) ? t : b),
    null,
  );
  const next = tiers.find((t) => subtotal < t.min);
  const freeDelivery = !!o.freeDeliveryMin && subtotal >= o.freeDeliveryMin;
  const nudges: string[] = [];
  if (o.freeDeliveryMin && !freeDelivery)
    nudges.push(`আর ${bdt(o.freeDeliveryMin - subtotal)} কিনলে ফ্রি ডেলিভারি`);
  if (next) nudges.push(`আর ${bdt(next.min - subtotal)} কিনলে ${tierLabel(next)}`);
  return {
    discount: best ? tierAmount(best, subtotal) : 0,
    label: best ? `${bdt(best.min)}+ কেনাকাটায় ${tierLabel(best)}` : null,
    freeDelivery,
    nudges,
  };
}

export function computeTotals(subtotal: number, delivery: number, discount: number) {
  return { subtotal, delivery, discount, total: Math.max(0, subtotal - discount) + delivery };
}
