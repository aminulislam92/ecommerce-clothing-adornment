import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { COURIER_LABEL } from "@/lib/courier/types";

// কুরিয়ারের হিসাব — কোন কুরিয়ারে কত পার্সেল পথে, কত টাকা পাওনা, কত ফেরত।
// কাস্টমারের কাছ থেকে কুরিয়ার যা তুলবে = COD অর্ডারের মোট − আগে দেওয়া টাকা (অনলাইনে দেওয়া অর্ডারে ০)।

export const courierLabel = (c: string | null) =>
  !c || c === "manual" ? "হাতে ডেলিভারি" : (COURIER_LABEL[c as keyof typeof COURIER_LABEL] ?? c);

/** SQL: এই অর্ডারে কুরিয়ার কত টাকা তুলবে */
export const COLLECT_SQL = Prisma.sql`CASE WHEN o."paymentMethod" = 'COD' THEN GREATEST(o.total - o."advancePaid", 0) ELSE 0 END`;

const DAY = 864e5;
const n = (v: unknown) => Number(v ?? 0);

export type CourierCard = {
  courier: string;
  label: string;
  transit: number;
  transitAmount: number;
  transitAge: [number, number, number]; // ০–৩, ৪–৭, ৮+ দিন
  due: number; // ডেলিভারড, টাকা আসেনি
  dueAmount: number;
  dueOldest: Date | null;
  returning: number; // ফেরত আসছে, দোকানে পৌঁছায়নি
  returningOldest: Date | null;
  returned30: number;
  returnCharge30: number;
  delivered30: number;
  successRate: number | null;
  avgDays: number | null;
  lastSettlement: Date | null;
};

export async function courierCards(now = Date.now()): Promise<CourierCard[]> {
  const since = new Date(now - 30 * DAY);
  const d3 = new Date(now - 3 * DAY);
  const d7 = new Date(now - 7 * DAY);
  const rows = await prisma.$queryRaw<
    {
      courier: string;
      transit: bigint;
      transit_amt: unknown;
      t0: bigint;
      t1: bigint;
      t2: bigint;
      due: bigint;
      due_amt: unknown;
      due_oldest: Date | null;
      returning: bigint;
      returning_oldest: Date | null;
      returned30: bigint;
      return_charge30: unknown;
      delivered30: bigint;
      avg_days: unknown;
    }[]
  >`
    SELECT o."courierName" AS courier,
      COUNT(*) FILTER (WHERE o.status = 'SHIPPED') AS transit,
      COALESCE(SUM(${COLLECT_SQL}) FILTER (WHERE o.status = 'SHIPPED'), 0) AS transit_amt,
      COUNT(*) FILTER (WHERE o.status = 'SHIPPED' AND o."shippedAt" >= ${d3}) AS t0,
      COUNT(*) FILTER (WHERE o.status = 'SHIPPED' AND o."shippedAt" < ${d3} AND o."shippedAt" >= ${d7}) AS t1,
      COUNT(*) FILTER (WHERE o.status = 'SHIPPED' AND (o."shippedAt" < ${d7} OR o."shippedAt" IS NULL)) AS t2,
      COUNT(*) FILTER (WHERE o.status = 'DELIVERED' AND o."settledAt" IS NULL AND ${COLLECT_SQL} > 0) AS due,
      COALESCE(SUM(${COLLECT_SQL}) FILTER (WHERE o.status = 'DELIVERED' AND o."settledAt" IS NULL), 0) AS due_amt,
      MIN(o."deliveredAt") FILTER (WHERE o.status = 'DELIVERED' AND o."settledAt" IS NULL AND ${COLLECT_SQL} > 0) AS due_oldest,
      COUNT(*) FILTER (WHERE o.status = 'RETURN_PENDING') AS returning,
      MIN(COALESCE(o."returningAt", o."updatedAt")) FILTER (WHERE o.status = 'RETURN_PENDING') AS returning_oldest,
      COUNT(*) FILTER (WHERE o.status = 'RETURNED' AND o."returnedAt" >= ${since}) AS returned30,
      COALESCE(SUM(o."returnCharge") FILTER (WHERE o.status = 'RETURNED' AND o."returnedAt" >= ${since}), 0) AS return_charge30,
      COUNT(*) FILTER (WHERE o.status = 'DELIVERED' AND o."deliveredAt" >= ${since}) AS delivered30,
      AVG(EXTRACT(EPOCH FROM (o."deliveredAt" - o."shippedAt")) / 86400)
        FILTER (WHERE o.status = 'DELIVERED' AND o."deliveredAt" >= ${since} AND o."shippedAt" IS NOT NULL) AS avg_days
    FROM "Order" o
    WHERE o."courierName" IS NOT NULL
      AND o.status IN ('SHIPPED', 'DELIVERED', 'RETURN_PENDING', 'RETURNED')
    GROUP BY 1
    ORDER BY 1`;
  const last = await prisma.courierSettlement.groupBy({ by: ["courier"], _max: { date: true } });
  const lastBy = new Map(last.map((l) => [l.courier, l._max.date]));
  return rows
    .map((r) => {
      const delivered30 = n(r.delivered30);
      const returned30 = n(r.returned30);
      return {
        courier: r.courier,
        label: courierLabel(r.courier),
        transit: n(r.transit),
        transitAmount: n(r.transit_amt),
        transitAge: [n(r.t0), n(r.t1), n(r.t2)] as [number, number, number],
        due: n(r.due),
        dueAmount: n(r.due_amt),
        dueOldest: r.due_oldest,
        returning: n(r.returning),
        returningOldest: r.returning_oldest,
        returned30,
        returnCharge30: n(r.return_charge30),
        delivered30,
        successRate:
          delivered30 + returned30 > 0
            ? Math.round((delivered30 / (delivered30 + returned30)) * 100)
            : null,
        avgDays: r.avg_days === null ? null : Math.round(n(r.avg_days) * 10) / 10,
        lastSettlement: lastBy.get(r.courier) ?? null,
      };
    })
    .filter((c) => c.transit || c.due || c.returning || c.returned30 || c.delivered30);
}

export type CourierView = "transit" | "due" | "returning" | "returned";
export const VIEW_LABEL: Record<CourierView, string> = {
  transit: "পথে আছে",
  due: "টাকা পাওনা",
  returning: "ফেরত আসছে",
  returned: "ফেরত এসেছে (৩০ দিন)",
};

export type CourierLine = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  trackingId: string | null;
  consignmentId: string | null;
  courierStatus: string | null;
  amount: number;
  returnCharge: number;
  since: Date | null; // পথে: কবে দিলেন; পাওনা: কবে ডেলিভারি; ফেরত: কবে শুরু/এল
};

export async function courierLines(
  courier: string,
  view: CourierView,
  now = Date.now(),
): Promise<CourierLine[]> {
  const cond =
    view === "transit"
      ? Prisma.sql`o.status = 'SHIPPED'`
      : view === "due"
        ? Prisma.sql`o.status = 'DELIVERED' AND o."settledAt" IS NULL AND ${COLLECT_SQL} > 0`
        : view === "returning"
          ? Prisma.sql`o.status = 'RETURN_PENDING'`
          : Prisma.sql`o.status = 'RETURNED' AND o."returnedAt" >= ${new Date(now - 30 * DAY)}`;
  const since =
    view === "transit"
      ? Prisma.sql`o."shippedAt"`
      : view === "due"
        ? Prisma.sql`o."deliveredAt"`
        : view === "returning"
          ? Prisma.sql`COALESCE(o."returningAt", o."updatedAt")`
          : Prisma.sql`o."returnedAt"`;
  const rows = await prisma.$queryRaw<
    {
      id: string;
      orderNumber: string;
      customerName: string;
      customerPhone: string;
      trackingId: string | null;
      consignmentId: string | null;
      courierStatus: string | null;
      amount: unknown;
      returnCharge: unknown;
      since: Date | null;
    }[]
  >`
    SELECT o.id, o."orderNumber", o."customerName", o."customerPhone",
      o."courierTrackingId" AS "trackingId", o."courierConsignmentId" AS "consignmentId",
      o."courierStatus", ${COLLECT_SQL} AS amount, o."returnCharge", ${since} AS since
    FROM "Order" o
    WHERE o."courierName" = ${courier} AND ${cond}
    ORDER BY ${since} ASC NULLS FIRST
    LIMIT 500`;
  return rows.map((r) => ({ ...r, amount: n(r.amount), returnCharge: n(r.returnCharge) }));
}

/** টাকা বুঝে নেওয়ার জন্য — ডেলিভারড, টাকা আসেনি */
export const unsettledOrders = (courier: string) => courierLines(courier, "due");

/** রাতের সারাংশ আর এলার্টের জন্য: কুরিয়ারভেদে পাওনা */
export async function dueByCourier() {
  const rows = await prisma.$queryRaw<
    { courier: string; amount: unknown; cnt: bigint; oldest: Date | null }[]
  >`
    SELECT o."courierName" AS courier, SUM(${COLLECT_SQL}) AS amount, COUNT(*) AS cnt,
      MIN(o."deliveredAt") AS oldest
    FROM "Order" o
    WHERE o."courierName" IS NOT NULL AND o.status = 'DELIVERED' AND o."settledAt" IS NULL
      AND ${COLLECT_SQL} > 0
    GROUP BY 1`;
  return rows.map((r) => ({
    courier: r.courier,
    label: courierLabel(r.courier),
    amount: n(r.amount),
    count: n(r.cnt),
    oldest: r.oldest,
  }));
}

export function generateSettlementNumber(now = new Date()) {
  const d = new Date(now.getTime() + 6 * 3600 * 1000);
  return `CS-${d.toISOString().slice(2, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;
}

export const SETTLE_METHOD_LABEL: Record<string, string> = {
  BANK: "ব্যাংক",
  BKASH: "বিকাশ",
  NAGAD: "নগদ",
  CASH: "নগদ টাকা (হাতে)",
};
