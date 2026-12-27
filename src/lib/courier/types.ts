import type { OrderStatus } from "@/generated/prisma/enums";

export type CourierId = "steadfast" | "pathao";

export const COURIER_LABEL: Record<CourierId, string> = { steadfast: "স্টিডফাস্ট", pathao: "পাঠাও" };

export type BookInput = {
  invoice: string; // আমাদের অর্ডার নম্বর
  name: string;
  phone: string;
  address: string;
  cod: number; // কুরিয়ার কত টাকা তুলবে
  note: string | null;
  itemDescription: string;
  itemQuantity: number;
};

export type BookResult =
  | { ok: true; consignmentId: string; trackingCode: string | null; status: string }
  | { ok: false; error: string };

export type StatusResult = { ok: true; status: string } | { ok: false; error: string };

/** কুরিয়ারের অবস্থা → আমাদের অর্ডারের অবস্থা (না মিললে null — শুধু টাইমলাইনে থাকে) */
export function mapCourierStatus(provider: CourierId, raw: string): OrderStatus | null {
  const s = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (provider === "steadfast") {
    if (s === "delivered" || s === "partial_delivered") return "DELIVERED";
    if (
      s === "cancelled" ||
      s.startsWith("cancelled_return") ||
      s.startsWith("partial_delivered_return")
    )
      return "RETURN_PENDING";
    return null;
  }
  // পাঠাও: order.delivered, order.returned, Delivered, Return ইত্যাদি
  const p = s.replace(/^order\./, "");
  if (p === "delivered" || p === "partial_delivery" || p === "partial_delivered")
    return "DELIVERED";
  if (p === "returned" || p === "return" || p === "paid_return" || p === "pickup_cancelled")
    return "RETURN_PENDING";
  return null;
}

/** কাস্টমার/মালিকের জন্য সহজ বাংলা */
export function courierStatusLabel(raw: string | null) {
  if (!raw) return "";
  const s = raw
    .toLowerCase()
    .replace(/^order\./, "")
    .replace(/[\s-]+/g, "_");
  const map: Record<string, string> = {
    in_review: "কুরিয়ার যাচাই করছে",
    pending: "পিকআপের অপেক্ষায়",
    hold: "কুরিয়ারে হোল্ড",
    delivered_approval_pending: "ডেলিভারড (কুরিয়ারের অনুমোদন বাকি)",
    partial_delivered_approval_pending: "আংশিক ডেলিভারি (অনুমোদন বাকি)",
    cancelled_approval_pending: "বাতিল (অনুমোদন বাকি)",
    delivered: "ডেলিভারড",
    partial_delivered: "আংশিক ডেলিভারড",
    cancelled: "বাতিল — ফেরত আসবে",
    created: "বুক হয়েছে",
    pickup_requested: "পিকআপের অনুরোধ",
    picked: "পিকআপ হয়েছে",
    in_transit: "পথে আছে",
    at_the_sorting_hub: "সর্টিং হাবে",
    assigned_for_delivery: "ডেলিভারির জন্য রাইডার",
    returned: "ফেরত",
    pickup_cancelled: "পিকআপ বাতিল",
  };
  return map[s] ?? raw;
}
