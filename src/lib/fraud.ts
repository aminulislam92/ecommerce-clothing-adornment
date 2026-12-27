import { prisma } from "@/lib/prisma";
import type { FraudScore } from "@/lib/courier/steadfast";

// কাস্টমার কতটা ভরসাযোগ্য — নিজের দোকানের ইতিহাস (সবসময়) + কুরিয়ার নেটওয়ার্কের রেকর্ড (চাইলে, কোটা আছে)
export const FRAUD_CACHE_DAYS = 3;

export type OwnHistory = { orders: number; delivered: number; failed: number; blocked: boolean };

export async function ownHistory(phone: string, excludeOrderId?: string): Promise<OwnHistory> {
  const [rows, blocked] = await Promise.all([
    prisma.order.groupBy({
      by: ["status"],
      where: { customerPhone: phone, ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}) },
      _count: { _all: true },
    }),
    prisma.blockedPhone.findUnique({ where: { phone } }),
  ]);
  const count = (pred: (s: string) => boolean) =>
    rows.filter((r) => pred(r.status)).reduce((n, r) => n + r._count._all, 0);
  return {
    orders: count(() => true),
    delivered: count((s) => s === "DELIVERED"),
    failed: count((s) => ["CANCELLED", "RETURN_PENDING", "RETURNED"].includes(s)),
    blocked: !!blocked,
  };
}

export async function cachedCourierScore(phone: string) {
  const row = await prisma.fraudCheck.findUnique({ where: { phone } });
  if (!row) return null;
  const fresh = row.checkedAt.getTime() > Date.now() - FRAUD_CACHE_DAYS * 86_400_000;
  return {
    data: row.data as unknown as FraudScore,
    checkedAt: row.checkedAt,
    fresh,
    provider: row.provider,
  };
}

/** ঝুঁকির মাত্রা — নিজের ইতিহাস আর কুরিয়ারের ডেলিভারি হার মিলিয়ে */
export function riskLevel(
  own: OwnHistory,
  courier: FraudScore | null,
): "high" | "medium" | "low" | "new" {
  if (own.blocked) return "high";
  const delivered = own.delivered + (courier?.delivered ?? 0);
  const failed = own.failed + (courier?.cancelled ?? 0);
  const total = delivered + failed;
  if (total === 0) return "new";
  const ratio = delivered / total;
  if (failed >= 2 && ratio < 0.5) return "high";
  if (ratio < 0.8) return "medium";
  return "low";
}
