// ক্রয়ের হিসাব — দাম ভাগ ও গড় কেনা দাম। সার্ভার আর ফর্ম (আগাম দেখানো) দুই জায়গায় একই নিয়ম।

export const PURCHASE_STATUS_LABEL: Record<string, string> = {
  DRAFT: "খসড়া",
  ORDERED: "অর্ডার দেওয়া",
  PARTIAL: "কিছু এসেছে",
  RECEIVED: "সব এসেছে",
  CANCELLED: "বাতিল",
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CASH: "নগদ",
  BKASH: "বিকাশ",
  NAGAD: "নগদ (মোবাইল)",
  BANK: "ব্যাংক",
  OTHER: "অন্যান্য",
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function purchaseTotals(
  items: { quantity: number; unitCost: number }[],
  extraCost: number,
  discount: number,
) {
  const subtotal = r2(items.reduce((s, i) => s + i.quantity * i.unitCost, 0));
  return { subtotal, total: r2(Math.max(0, subtotal + extraCost - discount)) };
}

/**
 * পণ্যের আসল কেনা দাম (landed cost): গাড়ি ভাড়া যোগ আর ছাড় বাদ, দামের অনুপাতে ভাগ।
 * যেমন ১০,০০০ টাকার মালে ৫০০ ভাড়া → প্রতিটির দাম ৫% বেশি।
 */
export function landedUnitCost(
  unitCost: number,
  subtotal: number,
  extraCost: number,
  discount: number,
) {
  if (subtotal <= 0) return r2(unitCost);
  return r2((unitCost * (subtotal + extraCost - discount)) / subtotal);
}

/** গড় কেনা দাম (weighted average) — আগের স্টক আগের দামে, নতুন মাল নতুন দামে */
export function weightedCost(
  oldStock: number,
  oldCost: number | null,
  qty: number,
  newCost: number,
) {
  if (oldCost === null || oldStock <= 0) return r2(newCost);
  return r2((oldStock * oldCost + qty * newCost) / (oldStock + qty));
}

/** ক্রয়ের নম্বর: PO-২৬১২২৭-৪৮২১ */
export function generatePurchaseNumber(now = new Date()) {
  const d = new Date(now.getTime() + 6 * 3600 * 1000); // ঢাকার তারিখ
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, "");
  return `PO-${ymd}-${Math.floor(1000 + Math.random() * 9000)}`;
}
