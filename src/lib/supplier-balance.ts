import { prisma } from "@/lib/prisma";

// খসড়া আর বাতিল ক্রয় বাকিতে ধরা হয় না
const COUNTED = ["ORDERED", "PARTIAL", "RECEIVED"] as const;

export type Balance = { purchased: number; paid: number; due: number };

/** সাপ্লায়ার অনুযায়ী মোট কেনা, পরিশোধ ও বাকি */
export async function supplierBalances(ids?: string[]): Promise<Map<string, Balance>> {
  const where = ids ? { supplierId: { in: ids } } : {};
  const [bought, paid] = await Promise.all([
    prisma.purchase.groupBy({
      by: ["supplierId"],
      where: { ...where, status: { in: [...COUNTED] } },
      _sum: { total: true },
    }),
    prisma.supplierPayment.groupBy({ by: ["supplierId"], where, _sum: { amount: true } }),
  ]);
  const out = new Map<string, Balance>();
  const get = (id: string) => out.get(id) ?? { purchased: 0, paid: 0, due: 0 };
  for (const b of bought) {
    if (!b.supplierId) continue;
    out.set(b.supplierId, { ...get(b.supplierId), purchased: Number(b._sum.total ?? 0) });
  }
  for (const p of paid)
    out.set(p.supplierId, { ...get(p.supplierId), paid: Number(p._sum.amount ?? 0) });
  for (const [k, v] of out)
    out.set(k, { ...v, due: Math.round((v.purchased - v.paid) * 100) / 100 });
  return out;
}

/** একটা ক্রয়ে কত দেওয়া হয়েছে */
export async function purchasePaid(purchaseIds: string[]) {
  if (!purchaseIds.length) return new Map<string, number>();
  const rows = await prisma.supplierPayment.groupBy({
    by: ["purchaseId"],
    where: { purchaseId: { in: purchaseIds } },
    _sum: { amount: true },
  });
  return new Map(rows.map((r) => [r.purchaseId!, Number(r._sum.amount ?? 0)]));
}
