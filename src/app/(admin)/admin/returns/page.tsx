import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { formatBDT } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { ReceiveReturn } from "@/components/admin/receive-return";
import { RETURN_REASON_LABEL, RETURN_STATUS_LABEL, RETURN_TONE } from "@/lib/returns";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "রিটার্ন" };

function daysAgo(days: number) {
  return new Date(Date.now() - days * 864e5);
}

type SP = Record<string, string | string[] | undefined>;
const TABS = [
  { key: "", label: "কুরিয়ার ফেরত" },
  { key: "customer", label: "কাস্টমারের ফেরত/বদল" },
  { key: "report", label: "কারণের হিসাব" },
] as const;

export default function ReturnsPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <>
      <PageHeader
        title="রিটার্ন"
        description="কুরিয়ার যে পার্সেল ফেরত দেয়, আর ডেলিভারির পরে কাস্টমার যা ফেরত বা বদল করেন।"
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Tabbed searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Tabbed({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab = typeof sp.t === "string" ? sp.t : "";
  return (
    <div className="grid gap-4">
      <nav aria-label="রিটার্নের ধরন" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key ? `/admin/returns?t=${t.key}` : "/admin/returns"}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              tab === t.key
                ? "bg-primary text-primary-foreground border-transparent"
                : "bg-background",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "customer" ? <CustomerReturns /> : tab === "report" ? <ReturnReport /> : <Returns />}
    </div>
  );
}

async function CustomerReturns() {
  await requirePermission("orders:view");
  const rows = await prisma.orderReturn.findMany({
    orderBy: [{ createdAt: "desc" }],
    take: 100,
    include: {
      order: { select: { orderNumber: true, customerName: true, customerPhone: true } },
      items: { select: { title: true, label: true, quantity: true } },
    },
  });
  const open = rows.filter((r) => r.status === "REQUESTED" || r.status === "RECEIVED");
  const done = rows.filter((r) => r.status === "CLOSED" || r.status === "CANCELLED");
  const list = (items: typeof rows) => (
    <ul className="grid gap-2">
      {items.map((r) => (
        <li key={r.id}>
          <Link
            href={`/admin/returns/${r.id}`}
            className="bg-background hover:border-foreground/30 grid gap-1 rounded-xl border p-3"
          >
            <p className="flex flex-wrap items-center gap-2 font-medium">
              <span className="font-mono">{r.number}</span>
              <span className="text-sm">{r.type === "EXCHANGE" ? "বদল" : "ফেরত"}</span>
              <span className={cn("rounded-full px-2 py-0.5 text-xs", RETURN_TONE[r.status])}>
                {RETURN_STATUS_LABEL[r.status]}
              </span>
            </p>
            <p className="text-muted-foreground text-sm">
              {r.order.customerName} · {r.order.orderNumber} ·{" "}
              {RETURN_REASON_LABEL[r.reason] ?? r.reason} · {dateFmt.format(r.createdAt)}
            </p>
            <p className="text-sm">
              {r.items
                .map((i) => `${i.title}${i.label ? ` (${i.label})` : ""} × ${i.quantity}`)
                .join(", ")}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="grid gap-6">
      <p className="text-muted-foreground text-sm">
        নতুন ফেরত/বদল নিতে ডেলিভারি হওয়া অর্ডারের পাতায় &ldquo;ফেরত / বদল&rdquo; চাপুন।
      </p>
      <section>
        <h2 className="mb-2 font-semibold">চলমান ({open.length.toLocaleString("bn-BD")})</h2>
        {open.length ? (
          list(open)
        ) : (
          <p className="text-muted-foreground text-sm">এখন কিছু চলমান নেই</p>
        )}
      </section>
      {done.length ? (
        <section>
          <h2 className="mb-2 font-semibold">শেষ/বাতিল</h2>
          {list(done)}
        </section>
      ) : null}
    </div>
  );
}

async function ReturnReport() {
  await requirePermission("reports:view");
  const since = daysAgo(90);
  const [byReason, custItems, courierItems, delivered, courier, shipping] = await Promise.all([
    prisma.orderReturn.groupBy({
      by: ["reason", "type"],
      where: { createdAt: { gte: since }, status: { not: "CANCELLED" } },
      _count: { _all: true },
      _sum: { refundAmount: true },
    }),
    prisma.orderReturnItem.groupBy({
      by: ["title"],
      where: { ret: { createdAt: { gte: since }, status: { not: "CANCELLED" } } },
      _sum: { quantity: true },
    }),
    prisma.orderItem.groupBy({
      by: ["productName"],
      where: { order: { status: "RETURNED", updatedAt: { gte: since } } },
      _sum: { quantity: true },
    }),
    prisma.order.count({ where: { status: "DELIVERED", updatedAt: { gte: since } } }),
    prisma.order.aggregate({
      where: { status: "RETURNED", updatedAt: { gte: since } },
      _count: { _all: true },
      _sum: { returnCharge: true },
    }),
    prisma.orderReturn.aggregate({
      where: { createdAt: { gte: since }, status: { not: "CANCELLED" } },
      _sum: { shippingCost: true },
    }),
  ]);
  const num = (v: number) => v.toLocaleString("bn-BD");
  const reasons = new Map<string, { count: number; exchange: number; refund: number }>();
  for (const r of byReason) {
    const cur = reasons.get(r.reason) ?? { count: 0, exchange: 0, refund: 0 };
    cur.count += r._count._all;
    if (r.type === "EXCHANGE") cur.exchange += r._count._all;
    cur.refund += Number(r._sum.refundAmount ?? 0);
    reasons.set(r.reason, cur);
  }
  const products = new Map<string, number>();
  for (const i of custItems)
    products.set(i.title, (products.get(i.title) ?? 0) + (i._sum.quantity ?? 0));
  for (const i of courierItems)
    products.set(i.productName, (products.get(i.productName) ?? 0) + (i._sum.quantity ?? 0));
  const top = [...products.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const courierCount = courier._count._all;
  const rate =
    delivered + courierCount ? Math.round((courierCount / (delivered + courierCount)) * 100) : null;
  const loss = Number(courier._sum.returnCharge ?? 0) + Number(shipping._sum.shippingCost ?? 0);

  return (
    <div className="grid gap-6">
      <p className="text-muted-foreground text-sm">গত ৯০ দিন</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {[
          ["কুরিয়ার ফেরত", `${num(courierCount)}টি${rate !== null ? ` (${num(rate)}%)` : ""}`],
          [
            "কাস্টমারের ফেরত/বদল",
            `${num([...reasons.values()].reduce((s, r) => s + r.count, 0))}টি`,
          ],
          ["ফেরতের খরচ (চার্জ)", `৳${num(Math.round(loss))}`],
        ].map(([k, v]) => (
          <div key={k} className="bg-background rounded-xl border p-3">
            <p className="text-muted-foreground text-xs">{k}</p>
            <p className="font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <section className="bg-background rounded-xl border p-4">
        <h2 className="mb-2 font-semibold">কাস্টমার কেন ফেরত/বদল করছেন</h2>
        {reasons.size === 0 ? (
          <p className="text-muted-foreground text-sm">এখনো কিছু নেই</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-muted-foreground text-left">
              <tr>
                <th className="py-1 font-normal">কারণ</th>
                <th className="py-1 text-right font-normal">মোট</th>
                <th className="py-1 text-right font-normal">বদল</th>
                <th className="py-1 text-right font-normal">টাকা ফেরত</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {[...reasons.entries()]
                .sort((a, b) => b[1].count - a[1].count)
                .map(([k, v]) => (
                  <tr key={k}>
                    <td className="py-1.5">{RETURN_REASON_LABEL[k] ?? k}</td>
                    <td className="py-1.5 text-right tabular-nums">{num(v.count)}</td>
                    <td className="py-1.5 text-right tabular-nums">{num(v.exchange)}</td>
                    <td className="py-1.5 text-right tabular-nums">৳{num(Math.round(v.refund))}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="bg-background rounded-xl border p-4">
        <h2 className="mb-2 font-semibold">সবচেয়ে বেশি ফেরত আসা পণ্য</h2>
        {top.length === 0 ? (
          <p className="text-muted-foreground text-sm">এখনো কিছু নেই</p>
        ) : (
          <ol className="grid gap-1 text-sm">
            {top.map(([name, qty]) => (
              <li key={name} className="flex justify-between gap-2">
                <span>{name}</span>
                <span className="tabular-nums">{num(qty)} পিস</span>
              </li>
            ))}
          </ol>
        )}
        <p className="text-muted-foreground mt-2 text-xs">
          কুরিয়ার ফেরত আর কাস্টমারের ফেরত/বদল মিলিয়ে
        </p>
      </section>
    </div>
  );
}

const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Dhaka",
});

async function Returns() {
  const user = await requirePermission("orders:view");
  const [pending, received] = await Promise.all([
    prisma.order.findMany({
      where: { status: "RETURN_PENDING" },
      orderBy: { updatedAt: "asc" },
      include: {
        items: { select: { id: true, productName: true, variantInfo: true, quantity: true } },
      },
    }),
    prisma.order.findMany({
      where: { status: "RETURNED" },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: { id: true, orderNumber: true, customerName: true, total: true, updatedAt: true },
    }),
  ]);
  const canUpdate = can(user.role, "orders:update");

  return (
    <div className="grid gap-6">
      <section>
        <h2 className="mb-2 font-semibold">ফেরত আসছে ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
            এখন কোনো পার্সেল ফেরত আসার অপেক্ষায় নেই। কুরিয়ার কোনো পার্সেল ফেরত দিলে অর্ডারের পেজ থেকে
            &ldquo;ফেরত আসছে&rdquo; করুন।
          </p>
        ) : (
          <ul className="grid gap-2">
            {pending.map((o) => (
              <li key={o.id} className="bg-background grid gap-3 rounded-xl border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="font-semibold underline-offset-4 hover:underline"
                    >
                      {o.orderNumber}
                    </Link>
                    <p className="text-muted-foreground text-sm">
                      {o.customerName} · {o.customerPhone}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {dateFmt.format(o.updatedAt)} থেকে অপেক্ষায়
                    </p>
                  </div>
                  <span className="font-semibold">{formatBDT(o.total)}</span>
                </div>
                <ul className="bg-shelf grid gap-1 rounded-lg p-2 text-sm">
                  {o.items.map((i) => (
                    <li key={i.id}>
                      {i.productName}
                      {i.variantInfo ? (
                        <span className="text-muted-foreground"> · {i.variantInfo}</span>
                      ) : null}{" "}
                      × {i.quantity}
                    </li>
                  ))}
                </ul>
                {canUpdate ? <ReceiveReturn id={o.id} orderNumber={o.orderNumber} /> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">সম্প্রতি রিসিভ হয়েছে</h2>
        {received.length === 0 ? (
          <p className="text-muted-foreground text-sm">এখনো কোনো রিটার্ন রিসিভ হয়নি।</p>
        ) : (
          <ul className="bg-background divide-y rounded-xl border">
            {received.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/admin/orders/${o.id}`}
                  className="flex items-center gap-2 px-3 py-2 text-sm"
                >
                  <span className="flex-1">
                    <span className="font-medium">{o.orderNumber}</span>
                    <span className="text-muted-foreground"> · {o.customerName}</span>
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {dateFmt.format(o.updatedAt)}
                  </span>
                  <span className="w-20 text-right">{formatBDT(o.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
