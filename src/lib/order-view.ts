import type { OrderStatus } from "@/generated/prisma/enums";

// কাস্টমারকে দেখানোর মতো অর্ডারের তথ্য — ঠিকানার শুধু জেলা/এলাকা, পুরো ঠিকানা বা নোট নয়
export type CustomerOrder = {
  orderNumber: string;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  subtotal: number;
  deliveryCharge: number;
  discount: number;
  total: number;
  paymentMethod: string;
  paymentStatus: string;
  place: string;
  items: {
    id: string;
    name: string;
    variantInfo: string | null;
    quantity: number;
    unitPrice: number;
  }[];
};

type OrderRow = {
  orderNumber: string;
  status: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
  subtotal: unknown;
  deliveryCharge: unknown;
  discount: unknown;
  total: unknown;
  paymentMethod: string;
  paymentStatus: string;
  shippingAddress: unknown;
  items: {
    id: string;
    productName: string;
    variantInfo: string | null;
    quantity: number;
    unitPrice: unknown;
  }[];
};

export function toCustomerOrder(o: OrderRow): CustomerOrder {
  const addr = (o.shippingAddress ?? {}) as { district?: string; area?: string };
  return {
    orderNumber: o.orderNumber,
    status: o.status,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    subtotal: Number(o.subtotal),
    deliveryCharge: Number(o.deliveryCharge),
    discount: Number(o.discount),
    total: Number(o.total),
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    place: [addr.area, addr.district].filter(Boolean).join(", "),
    items: o.items.map((i) => ({
      id: i.id,
      name: i.productName,
      variantInfo: i.variantInfo,
      quantity: i.quantity,
      unitPrice: Number(i.unitPrice),
    })),
  };
}

// কাস্টমারের ভাষায় অবস্থা
export const CUSTOMER_STATUS: Record<OrderStatus, { label: string; hint: string }> = {
  PENDING: { label: "অর্ডার পেয়েছি", hint: "শীঘ্রই ফোন করে কনফার্ম করা হবে।" },
  ON_HOLD: { label: "অপেক্ষায় আছে", hint: "কোনো প্রশ্ন থাকলে দোকানে ফোন করুন।" },
  CONFIRMED: { label: "কনফার্ম হয়েছে", hint: "পণ্য প্যাক করে কুরিয়ারে দেওয়া হবে।" },
  PROCESSING: { label: "প্যাক হচ্ছে", hint: "খুব শীঘ্রই কুরিয়ারে দেওয়া হবে।" },
  SHIPPED: { label: "কুরিয়ারে আছে", hint: "কুরিয়ার থেকে ফোন এলে পণ্য বুঝে নিন।" },
  DELIVERED: { label: "ডেলিভারি হয়েছে", hint: "আমাদের থেকে কেনার জন্য ধন্যবাদ!" },
  CANCELLED: { label: "বাতিল হয়েছে", hint: "ভুল করে বাতিল হলে দোকানে ফোন করুন।" },
  RETURN_PENDING: {
    label: "ফেরত যাচ্ছে",
    hint: "পার্সেলটি দোকানে ফেরত যাচ্ছে। প্রশ্ন থাকলে দোকানে ফোন করুন।",
  },
  RETURNED: { label: "ফেরত এসেছে", hint: "বিস্তারিত জানতে দোকানে ফোন করুন।" },
};

/** ধাপের তালিকা: বাতিল/ফেরত/অপেক্ষা ধাপে পড়ে না, আলাদা বার্তা দেখায় */
export const STEPS: OrderStatus[] = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"];
