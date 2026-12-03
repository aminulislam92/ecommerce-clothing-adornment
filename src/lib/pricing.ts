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

/** ভ্যারিয়েন্টের নিজের দাম → না থাকলে পণ্যের সেল প্রাইস → না থাকলে মূল দাম */
export function unitPrice(
  variantPrice: number | null,
  product: { basePrice: number; salePrice: number | null },
) {
  return variantPrice ?? product.salePrice ?? product.basePrice;
}

export type CouponLike = {
  type: "PERCENT" | "FIXED";
  value: number;
  minOrder: number;
  maxUses: number | null;
  usedCount: number;
  expiresAt: Date | null;
  isActive: boolean;
};

/** কুপন খাটে কিনা আর কত টাকা ছাড় — না খাটলে কারণসহ */
export function evaluateCoupon(
  coupon: CouponLike | null,
  subtotal: number,
  now: Date,
): { ok: true; discount: number } | { ok: false; error: string } {
  if (!coupon || !coupon.isActive) return { ok: false, error: "এই কুপন কোড সঠিক নয়" };
  if (coupon.expiresAt && coupon.expiresAt < now) return { ok: false, error: "কুপনের মেয়াদ শেষ" };
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses)
    return { ok: false, error: "কুপনটি আর ব্যবহার করা যাবে না" };
  if (subtotal < coupon.minOrder)
    return { ok: false, error: `কমপক্ষে ৳${coupon.minOrder} টাকার কেনাকাটায় কুপন খাটবে` };
  const raw =
    coupon.type === "PERCENT" ? Math.round((subtotal * coupon.value) / 100) : coupon.value;
  return { ok: true, discount: Math.min(raw, subtotal) };
}

export function computeTotals(subtotal: number, delivery: number, discount: number) {
  return { subtotal, delivery, discount, total: Math.max(0, subtotal - discount) + delivery };
}
