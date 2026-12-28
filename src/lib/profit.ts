import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { applyRecurringExpenses, monthRange } from "@/lib/expenses";

/**
 * লাভ-ক্ষতি — একটা মাসের হিসাব (ঢাকার সময়ে)
 * বিক্রি = যে অর্ডার এই মাসে ডেলিভারি হয়েছে (পরে ফেরত এলে বাদ পড়ে)
 * কেনা দাম = বিক্রির মুহূর্তের কেনা দাম (OrderItem.unitCost); না থাকলে আলাদা দেখানো হয়
 */
export type ProfitSummary = {
  orders: number;
  productSales: number;
  discount: number;
  deliveryIncome: number;
  revenue: number; // productSales − discount + deliveryIncome
  refunds: number;
  cogs: number;
  restockedCost: number; // ফেরত এসে স্টকে ওঠা মালের কেনা দাম — কেনা দাম থেকে বাদ
  noCostSales: number;
  noCostUnits: number;
  grossProfit: number;
  returnCharges: number; // কুরিয়ার ফেরতের চার্জ + কাস্টমারের ফেরত আনার খরচ
  courierFees: number; // কুরিয়ার টাকা দেওয়ার সময় কাটা ডেলিভারি + COD চার্জ (ফেরত চার্জ ওপরে আলাদা)
  damagedStock: number; // নষ্ট/হারানো মাল (এখনকার কেনা দামে)
  expenses: { category: string; amount: number }[];
  expenseTotal: number;
  netProfit: number;
};

const num = (v: Prisma.Decimal | number | bigint | null | undefined) => Number(v ?? 0);

export async function profitSummary(month: string): Promise<ProfitSummary> {
  const { from, to, dayStart, dayEnd } = monthRange(month);
  await applyRecurringExpenses();
  const [
    sales,
    items,
    refunds,
    restocked,
    courierReturns,
    retShipping,
    damaged,
    expenses,
    settled,
  ] = await Promise.all([
    prisma.order.aggregate({
      where: { status: "DELIVERED", deliveredAt: { gte: from, lt: to } },
      _count: { _all: true },
      _sum: { subtotal: true, discount: true, deliveryCharge: true },
    }),
    prisma.$queryRaw<{ cogs: number; nocost: number; nocostunits: bigint }[]>`
        SELECT COALESCE(SUM(i."unitCost" * i.quantity) FILTER (WHERE i."unitCost" IS NOT NULL), 0)::float AS cogs,
               COALESCE(SUM(i."unitPrice" * i.quantity) FILTER (WHERE i."unitCost" IS NULL), 0)::float AS nocost,
               COALESCE(SUM(i.quantity) FILTER (WHERE i."unitCost" IS NULL), 0)::bigint AS nocostunits
        FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId"
        WHERE o.status = 'DELIVERED' AND o."deliveredAt" >= ${from} AND o."deliveredAt" < ${to}`,
    prisma.orderReturn.aggregate({
      where: { refundedAt: { gte: from, lt: to }, status: { not: "CANCELLED" } },
      _sum: { refundAmount: true },
    }),
    prisma.$queryRaw<{ cost: number }[]>`
        SELECT COALESCE(SUM(oi."unitCost" * ri.quantity), 0)::float AS cost
        FROM "OrderReturnItem" ri
        JOIN "OrderReturn" r ON r.id = ri."returnId"
        JOIN "OrderItem" oi ON oi.id = ri."orderItemId"
        WHERE ri.condition = 'RESELLABLE' AND r."receivedAt" >= ${from} AND r."receivedAt" < ${to}`,
    prisma.order.aggregate({
      where: { status: "RETURNED", returnedAt: { gte: from, lt: to } },
      _sum: { returnCharge: true },
    }),
    prisma.orderReturn.aggregate({
      where: { createdAt: { gte: from, lt: to }, status: { not: "CANCELLED" } },
      _sum: { shippingCost: true },
    }),
    prisma.$queryRaw<{ cost: number }[]>`
        SELECT COALESCE(SUM(-m.change * COALESCE(v."costPrice", 0)), 0)::float AS cost
        FROM "StockMovement" m JOIN "ProductVariant" v ON v.id = m."variantId"
        WHERE m.reason IN ('DAMAGE', 'LOSS') AND m.change < 0
          AND m."createdAt" >= ${from} AND m."createdAt" < ${to}`,
    prisma.expense.groupBy({
      by: ["category"],
      where: { date: { gte: dayStart, lt: dayEnd } },
      _sum: { amount: true },
    }),
    prisma.courierSettlement.aggregate({
      where: { date: { gte: dayStart, lt: dayEnd } },
      _sum: { deliveryFee: true, codFee: true },
    }),
  ]);

  const productSales = num(sales._sum.subtotal);
  const discount = num(sales._sum.discount);
  const deliveryIncome = num(sales._sum.deliveryCharge);
  const revenue = productSales - discount + deliveryIncome;
  const refundTotal = num(refunds._sum.refundAmount);
  const cogs = items[0]?.cogs ?? 0;
  const restockedCost = restocked[0]?.cost ?? 0;
  const grossProfit = revenue - refundTotal - (cogs - restockedCost);
  const returnCharges = num(courierReturns._sum.returnCharge) + num(retShipping._sum.shippingCost);
  const damagedStock = damaged[0]?.cost ?? 0;
  const courierFees = num(settled._sum.deliveryFee) + num(settled._sum.codFee);
  const ex = expenses
    .map((e) => ({ category: e.category as string, amount: num(e._sum.amount) }))
    .filter((e) => e.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const expenseTotal = ex.reduce((s, e) => s + e.amount, 0);
  return {
    orders: sales._count._all,
    productSales,
    discount,
    deliveryIncome,
    revenue,
    refunds: refundTotal,
    cogs,
    restockedCost,
    noCostSales: items[0]?.nocost ?? 0,
    noCostUnits: Number(items[0]?.nocostunits ?? 0),
    grossProfit,
    returnCharges,
    courierFees,
    damagedStock,
    expenses: ex,
    expenseTotal,
    netProfit: grossProfit - returnCharges - courierFees - damagedStock - expenseTotal,
  };
}

export type ProfitRow = {
  id: string;
  name: string;
  units: number;
  sales: number;
  cost: number | null; // কোনো লাইনের কেনা দাম না থাকলে null
  profit: number | null;
  margin: number | null;
  missingCost: boolean;
};

/** পণ্য বা ক্যাটাগরি অনুযায়ী লাভ (ছাড় পণ্যের দামে ভাগ করা হয়নি — পণ্যের দামে) */
export async function profitBy(month: string, by: "product" | "category"): Promise<ProfitRow[]> {
  const { from, to } = monthRange(month);
  const key =
    by === "product"
      ? Prisma.sql`COALESCE(p.id, 'x:' || i."productName")`
      : Prisma.sql`COALESCE(c.id, 'none')`;
  const name =
    by === "product"
      ? Prisma.sql`COALESCE(MIN(p.name), MIN(i."productName"))`
      : Prisma.sql`COALESCE(MIN(c.name), 'ক্যাটাগরি নেই')`;
  const rows = await prisma.$queryRaw<
    { id: string; name: string; units: bigint; sales: number; cost: number; missing: bigint }[]
  >`
    SELECT ${key} AS id, ${name} AS name,
           SUM(i.quantity)::bigint AS units,
           SUM(i."unitPrice" * i.quantity)::float AS sales,
           COALESCE(SUM(i."unitCost" * i.quantity), 0)::float AS cost,
           SUM(i.quantity) FILTER (WHERE i."unitCost" IS NULL)::bigint AS missing
    FROM "OrderItem" i
    JOIN "Order" o ON o.id = i."orderId"
    LEFT JOIN "ProductVariant" v ON v.id = i."variantId"
    LEFT JOIN "Product" p ON p.id = v."productId"
    LEFT JOIN "Category" c ON c.id = p."categoryId"
    WHERE o.status = 'DELIVERED' AND o."deliveredAt" >= ${from} AND o."deliveredAt" < ${to}
    GROUP BY 1
    ORDER BY sales DESC
    LIMIT 200`;
  return rows.map((r) => {
    const missingUnits = Number(r.missing ?? 0);
    // কোনো লাইনের কেনা দাম না থাকলে লাভ বলা যায় না — আধা হিসাবে বেশি লাভ দেখানোর চেয়ে ফাঁকা রাখা ভালো
    const known = missingUnits === 0;
    const profit = known ? r.sales - r.cost : null;
    return {
      id: r.id,
      name: r.name,
      units: Number(r.units),
      sales: r.sales,
      cost: known ? r.cost : null,
      profit,
      margin: profit !== null && r.sales > 0 ? Math.round((profit / r.sales) * 100) : null,
      missingCost: !known,
    };
  });
}
