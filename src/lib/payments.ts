import type { PaymentMethod } from "@/generated/prisma/enums";

// হাতে যোগ করা যায় এমন পেমেন্টের মাধ্যম (গেটওয়ে পেমেন্ট নিজে থেকে আসে)
export const MANUAL_METHODS = ["BKASH", "NAGAD", "ROCKET", "CASH", "BANK_TRANSFER"] as const;
export type ManualMethod = (typeof MANUAL_METHODS)[number];

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  COD: "ক্যাশ অন ডেলিভারি",
  SSLCOMMERZ: "SSLCommerz",
  BKASH: "বিকাশ",
  NAGAD: "নগদ",
  ROCKET: "রকেট",
  CASH: "নগদ টাকা (হাতে)",
  BANK_TRANSFER: "ব্যাংক",
};

/** হাতে যোগ করা পেমেন্টে TrxID না থাকলে নিজস্ব আইডি */
export const isGeneratedTranId = (id: string) => id.startsWith("manual-");
