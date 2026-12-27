import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";

// কাস্টমার = ফোন নম্বর। বেশিরভাগ অর্ডার লগইন ছাড়া আসে, তাই অ্যাকাউন্ট নয়, ফোন ধরে হিসাব।
export type CustomerRow = {
  phone: string;
  name: string;
  orders: number;
  delivered: number;
  failed: number; // বাতিল + ফেরত
  spent: number; // ডেলিভারড অর্ডারের মোট
  lastOrderAt: Date;
  blocked: boolean;
};

export type CustomerFilter = "all" | "risky" | "repeat" | "blocked";

/** ঝুঁকিপূর্ণ: অন্তত ২টি বাতিল/ফেরত এবং ডেলিভারির চেয়ে বেশি বা সমান */
export async function listCustomers(opts: {
  q: string;
  filter: CustomerFilter;
  page: number;
  pageSize: number;
}) {
  const q = opts.q.trim();
  const digits = q.replace(/\D/g, "");
  const search = q
    ? Prisma.sql`AND (o."customerPhone" LIKE ${"%" + (digits || q) + "%"} OR o."customerName" ILIKE ${"%" + q + "%"})`
    : Prisma.empty;
  const having =
    opts.filter === "risky"
      ? Prisma.sql`HAVING COUNT(*) FILTER (WHERE o.status IN ('CANCELLED','RETURN_PENDING','RETURNED')) >= 2
          AND COUNT(*) FILTER (WHERE o.status IN ('CANCELLED','RETURN_PENDING','RETURNED')) >= COUNT(*) FILTER (WHERE o.status = 'DELIVERED')`
      : opts.filter === "repeat"
        ? Prisma.sql`HAVING COUNT(*) FILTER (WHERE o.status = 'DELIVERED') >= 2`
        : opts.filter === "blocked"
          ? Prisma.sql`HAVING o."customerPhone" IN (SELECT phone FROM "BlockedPhone")`
          : Prisma.empty;

  const base = Prisma.sql`
    FROM "Order" o
    WHERE 1=1 ${search}
    GROUP BY o."customerPhone"
    ${having}`;

  const [rows, totalRows] = await Promise.all([
    prisma.$queryRaw<
      {
        phone: string;
        name: string;
        orders: bigint;
        delivered: bigint;
        failed: bigint;
        spent: Prisma.Decimal | null;
        last: Date;
        blocked: boolean;
      }[]
    >`
      SELECT o."customerPhone" AS phone,
        (ARRAY_AGG(o."customerName" ORDER BY o."createdAt" DESC))[1] AS name,
        COUNT(*) AS orders,
        COUNT(*) FILTER (WHERE o.status = 'DELIVERED') AS delivered,
        COUNT(*) FILTER (WHERE o.status IN ('CANCELLED','RETURN_PENDING','RETURNED')) AS failed,
        SUM(o.total) FILTER (WHERE o.status = 'DELIVERED') AS spent,
        MAX(o."createdAt") AS last,
        EXISTS (SELECT 1 FROM "BlockedPhone" b WHERE b.phone = o."customerPhone") AS blocked
      ${base}
      ORDER BY MAX(o."createdAt") DESC
      LIMIT ${opts.pageSize} OFFSET ${(opts.page - 1) * opts.pageSize}`,
    prisma.$queryRaw<
      { n: bigint }[]
    >`SELECT COUNT(*) AS n FROM (SELECT o."customerPhone" ${base}) t`,
  ]);

  return {
    total: Number(totalRows[0]?.n ?? 0),
    customers: rows.map((r): CustomerRow => ({
      phone: r.phone,
      name: r.name,
      orders: Number(r.orders),
      delivered: Number(r.delivered),
      failed: Number(r.failed),
      spent: Number(r.spent ?? 0),
      lastOrderAt: r.last,
      blocked: r.blocked,
    })),
  };
}

export function isRisky(c: { failed: number; delivered: number }) {
  return c.failed >= 2 && c.failed >= c.delivered;
}

export async function isPhoneBlocked(phone: string) {
  return !!(await prisma.blockedPhone.findUnique({ where: { phone } }));
}
