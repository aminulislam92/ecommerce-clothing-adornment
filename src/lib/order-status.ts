import type { OrderStatus } from "@/generated/prisma/enums";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "নতুন",
  ON_HOLD: "অপেক্ষায়",
  CONFIRMED: "কনফার্ম",
  PROCESSING: "প্যাকিং",
  SHIPPED: "কুরিয়ারে",
  DELIVERED: "ডেলিভারড",
  CANCELLED: "বাতিল",
  RETURN_PENDING: "ফেরত আসছে",
  RETURNED: "ফেরত",
};

export const STATUS_STYLE: Record<OrderStatus, string> = {
  PENDING: "bg-amber-100 text-amber-900",
  ON_HOLD: "bg-slate-200 text-slate-800",
  CONFIRMED: "bg-sky-100 text-sky-900",
  PROCESSING: "bg-indigo-100 text-indigo-900",
  SHIPPED: "bg-violet-100 text-violet-900",
  DELIVERED: "bg-emerald-100 text-emerald-900",
  CANCELLED: "bg-rose-100 text-rose-900",
  RETURN_PENDING: "bg-orange-50 text-orange-800 ring-1 ring-orange-200",
  RETURNED: "bg-orange-100 text-orange-900",
};

// কোন অবস্থা থেকে কোথায় যাওয়া যায় — বাতিল/ফেরত চূড়ান্ত (স্টক ফেরত যায়, তাই উল্টানো যায় না)
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "ON_HOLD", "CANCELLED"],
  ON_HOLD: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "SHIPPED", "ON_HOLD", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  // কুরিয়ার ফেরত দিলে আগে "ফেরত আসছে" — পার্সেল হাতে পেয়ে রিটার্ন পেজ থেকে রিসিভ, তখন স্টকে
  SHIPPED: ["DELIVERED", "RETURN_PENDING"],
  DELIVERED: ["RETURN_PENDING"],
  RETURN_PENDING: ["RETURNED", "DELIVERED"],
  CANCELLED: [],
  RETURNED: [],
};

export const RESTOCK_STATUSES: OrderStatus[] = ["CANCELLED", "RETURNED"];

export const ORDER_STATUSES = Object.keys(STATUS_LABEL) as OrderStatus[];

// কুরিয়ারে দেওয়ার পর অর্ডার বদলানো যায় না — পার্সেলের সাথে মিল রাখতে
export const EDITABLE: OrderStatus[] = ["PENDING", "ON_HOLD", "CONFIRMED"];
