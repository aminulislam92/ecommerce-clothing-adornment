import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { STOCK_REASON_LABEL } from "@/lib/stock";
import { cn } from "@/lib/utils";

const timeFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});
const n = (v: number) => v.toLocaleString("bn-BD");

/** স্টকের খাতা — পণ্যের সব ভ্যারিয়েন্টের সাম্প্রতিক বদল */
export async function StockHistory({ productId, take = 30 }: { productId: string; take?: number }) {
  const rows = await prisma.stockMovement.findMany({
    where: { productId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
  });
  const userIds = [...new Set(rows.map((r) => r.userId).filter(Boolean))] as string[];
  const orderIds = [...new Set(rows.map((r) => r.orderId).filter(Boolean))] as string[];
  const [users, orders] = await Promise.all([
    userIds.length
      ? prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
      : [],
    orderIds.length
      ? prisma.order.findMany({
          where: { id: { in: orderIds } },
          select: { id: true, orderNumber: true },
        })
      : [],
  ]);
  const who = new Map(users.map((u) => [u.id, u.name]));
  const orderNo = new Map(orders.map((o) => [o.id, o.orderNumber]));

  return (
    <section className="bg-background rounded-xl border p-4" aria-labelledby="stock-history">
      <h2 id="stock-history" className="font-semibold">
        স্টকের খাতা
      </h2>
      <p className="text-muted-foreground text-sm">
        প্রতিটি বদল — কে, কখন, কেন। এখানকার লাইন কখনো মোছে না।
      </p>
      {rows.length === 0 ? (
        <p className="text-muted-foreground mt-3 text-sm">এখনো কিছু নেই</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-muted-foreground text-left">
              <tr>
                <th className="py-1.5 pr-3 font-normal">সময়</th>
                <th className="py-1.5 pr-3 font-normal">ভ্যারিয়েন্ট</th>
                <th className="py-1.5 pr-3 font-normal">কারণ</th>
                <th className="py-1.5 pr-3 text-right font-normal">বদল</th>
                <th className="py-1.5 pr-3 text-right font-normal">পরে</th>
                <th className="py-1.5 font-normal">কে / অর্ডার</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-1.5 pr-3 whitespace-nowrap">{timeFmt.format(r.createdAt)}</td>
                  <td className="py-1.5 pr-3">{r.label || r.sku}</td>
                  <td className="py-1.5 pr-3">
                    {STOCK_REASON_LABEL[r.reason] ?? r.reason}
                    {r.note ? <span className="text-muted-foreground"> — {r.note}</span> : null}
                  </td>
                  <td
                    className={cn(
                      "py-1.5 pr-3 text-right font-medium tabular-nums",
                      r.change > 0 ? "text-emerald-700" : "text-rose-700",
                    )}
                  >
                    {r.change > 0 ? "+" : "−"}
                    {n(Math.abs(r.change))}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{n(r.after)}</td>
                  <td className="py-1.5">
                    {r.orderId && orderNo.get(r.orderId) ? (
                      <Link
                        href={`/admin/orders/${r.orderId}`}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {orderNo.get(r.orderId)}
                      </Link>
                    ) : r.userId ? (
                      (who.get(r.userId) ?? "স্টাফ")
                    ) : (
                      <span className="text-muted-foreground">দোকান</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
