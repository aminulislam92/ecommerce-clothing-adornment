// ব্রাউজারেও লাগে — এখানে ডাটাবেস import নয়
import type { AlertKind } from "@/generated/prisma/enums";
import type { Permission } from "@/lib/permissions";

export const ALERT_KIND_LABEL: Record<AlertKind, string> = {
  NEW_ORDER: "নতুন অর্ডার",
  ONLINE_PAYMENT: "অনলাইন পেমেন্ট",
  LOW_STOCK: "স্টক কম",
  OUT_OF_STOCK: "স্টক শেষ",
  COURIER_RETURN: "কুরিয়ার ফেরত দিচ্ছে",
  STUCK_SHIPPED: "কুরিয়ারে আটকে আছে",
  INCOMPLETE: "অসম্পূর্ণ অর্ডার জমেছে",
  SUPPLIER_DUE: "সাপ্লায়ারের বাকি",
  PURCHASE_DUE: "ক্রয়ের মাল আসার কথা",
  COURIER_DUE: "কুরিয়ারের কাছে টাকা পাওনা",
  RETURN_NOT_RECEIVED: "ফেরত পার্সেল পৌঁছায়নি",
  RETURN_RATE: "ফেরতের হার বেশি",
  SETTLEMENT_SHORT: "কুরিয়ার টাকা কম দিয়েছে",
};

/** কোন নোটিফিকেশন কে দেখবে */
export const ALERT_PERMISSION: Record<AlertKind, Permission> = {
  NEW_ORDER: "orders:view",
  ONLINE_PAYMENT: "orders:view",
  LOW_STOCK: "products:edit",
  OUT_OF_STOCK: "products:edit",
  COURIER_RETURN: "orders:update",
  STUCK_SHIPPED: "orders:update",
  INCOMPLETE: "orders:update",
  SUPPLIER_DUE: "purchases:manage",
  PURCHASE_DUE: "purchases:manage",
  COURIER_DUE: "couriers:manage",
  RETURN_NOT_RECEIVED: "orders:update",
  RETURN_RATE: "couriers:manage",
  SETTLEMENT_SHORT: "couriers:manage",
};

/** মালিকের ফোনে SMS বাছাই করা যায় যেগুলোর (নতুন অর্ডারের SMS আলাদা সেটিংসে আগে থেকেই আছে) */
export const SMS_ALERT_KINDS = [
  "ONLINE_PAYMENT",
  "OUT_OF_STOCK",
  "LOW_STOCK",
  "COURIER_RETURN",
  "STUCK_SHIPPED",
  "INCOMPLETE",
  "SUPPLIER_DUE",
  "PURCHASE_DUE",
  "COURIER_DUE",
  "RETURN_NOT_RECEIVED",
  "RETURN_RATE",
  "SETTLEMENT_SHORT",
] as const satisfies readonly AlertKind[];
export type SmsAlertKind = (typeof SMS_ALERT_KINDS)[number];
