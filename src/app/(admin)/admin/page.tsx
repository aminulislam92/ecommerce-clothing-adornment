import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, ArrowRight, Plus } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isLowStock } from "@/lib/stock";
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { formatBDT } from "@/lib/format";
import { STATUS_LABEL, STATUS_STYLE } from "@/lib/order-status";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "ড্যাশবোর্ড" };

export default function AdminDashboard() {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Dashboard />
    </Suspense>
  );
}

const DAY = 24 * 3600 * 1000;
const BD = 6 * 3600 * 1000; // বাংলাদেশ UTC+6
/** বাংলাদেশ সময়ে আজকের শুরু (রাত ১২টা) */
const dhakaDayStart = (t: number) => new Date(Math.floor((t + BD) / DAY) * DAY - BD);
const counted: Prisma.OrderWhereInput = {
  status: { notIn: ["CANCELLED", "RETURN_PENDING", "RETURNED"] },
};

const dayFmt = new Intl.DateTimeFormat("bn-BD", { weekday: "short", timeZone: "Asia/Dhaka" });
const timeFmt = new Intl.DateTimeFormat("bn-BD", {
  hour: "numeric",
  minute: "2-digit",
  day: "numeric",
  month: "short",
  timeZone: "Asia/Dhaka",
});

function Stat({
  label,
  value,
  sub,
  href,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  href?: string;
  tone?: "warn";
}) {
  const body = (
    <>
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {sub ? <p className="text-muted-foreground mt-0.5 text-xs">{sub}</p> : null}
    </>
  );
  const cls = cn(
    "bg-background block rounded-xl border p-4",
    tone === "warn" && "border-amber-300 bg-amber-50",
    href && "hover:border-foreground/30",
  );
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** আজ, গত ৭ দিন, এই মাস, গত ৩০ দিন — রিকোয়েস্টের সময় হিসাব */
function dateRanges() {
  const now = Date.now();
  const today = dhakaDayStart(now);
  const dhakaNow = new Date(now + BD);
  return {
    today,
    week: new Date(today.getTime() - 6 * DAY),
    prevWeek: new Date(today.getTime() - 13 * DAY),
    month: new Date(Date.UTC(dhakaNow.getUTCFullYear(), dhakaNow.getUTCMonth(), 1) - BD),
    last30: new Date(now - 30 * DAY),
  };
}

async function Dashboard() {
  const user = await requirePermission("dashboard:view");
  const { today, week, prevWeek, month, last30 } = dateRanges();

  const [todayAgg, monthAgg, pending, onHold, shipped, weekOrders, lowStock, top, recent, prevAgg] =
    await Promise.all([
      prisma.order.aggregate({
        where: { ...counted, createdAt: { gte: today } },
        _count: true,
        _sum: { total: true },
      }),
      prisma.order.aggregate({
        where: { ...counted, createdAt: { gte: month } },
        _count: true,
        _sum: { total: true },
      }),
      prisma.order.count({ where: { status: "PENDING" } }),
      prisma.order.count({ where: { status: "ON_HOLD" } }),
      prisma.order.findMany({
        where: { status: "SHIPPED" },
        select: { total: true, advancePaid: true },
      }),
      prisma.order.findMany({
        where: { ...counted, createdAt: { gte: week } },
        select: { createdAt: true, total: true },
      }),
      prisma.productVariant
        .findMany({
          // প্রতিটি ভ্যারিয়েন্টের নিজের সীমা থাকতে পারে — তাই কিছু বেশি এনে বাছাই
          where: { stock: { lte: 1000 }, isActive: true, product: { isActive: true } },
          orderBy: [{ stock: "asc" }, { sku: "asc" }],
          take: 200,
          select: {
            sku: true,
            stock: true,
            lowStockAt: true,
            label: true,
            product: { select: { id: true, name: true, nameBn: true } },
          },
        })
        .then((rows) => rows.filter(isLowStock).slice(0, 8)),
      prisma.orderItem.groupBy({
        by: ["productName"],
        where: { order: { ...counted, createdAt: { gte: last30 } } },
        _sum: { quantity: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: 5,
      }),
      prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          total: true,
          status: true,
          createdAt: true,
        },
      }),
      prisma.order.aggregate({
        where: { ...counted, createdAt: { gte: prevWeek, lt: week } },
        _count: true,
        _sum: { total: true },
      }),
    ]);

  const codDue = shipped.reduce((s, o) => s + Number(o.total) - Number(o.advancePaid), 0);
  // গত ৭ দিনের বিক্রি — দিন অনুযায়ী
  const days = Array.from({ length: 7 }, (_, i) => {
    const start = week.getTime() + i * DAY;
    const list = weekOrders.filter(
      (o) => o.createdAt.getTime() >= start && o.createdAt.getTime() < start + DAY,
    );
    return { start, count: list.length, total: list.reduce((s, o) => s + Number(o.total), 0) };
  });
  const maxDay = Math.max(1, ...days.map((d) => d.total));
  // আগের ৭ দিনের সাথে তুলনা
  const weekTotal = days.reduce((s, d) => s + d.total, 0);
  const prevTotal = Number(prevAgg._sum.total ?? 0);
  const change = prevTotal > 0 ? Math.round(((weekTotal - prevTotal) / prevTotal) * 100) : null;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">ড্যাশবোর্ড</h1>
        <div className="flex gap-2">
          <Link
            href="/admin/orders/new"
            className="bg-primary text-primary-foreground inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium"
          >
            <Plus className="size-4" /> অর্ডার তুলুন
          </Link>
          <Link
            href="/admin/products/new"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium"
          >
            <Plus className="size-4" /> পণ্য
          </Link>
        </div>
      </div>

      {pending > 0 ? (
        <Link
          href="/admin/orders?status=PENDING"
          className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
        >
          <AlertTriangle className="size-5 shrink-0" />
          <span className="flex-1">
            <span className="font-semibold">{String(pending)}টি নতুন অর্ডার</span> কনফার্মের অপেক্ষায় —
            ফোন করে কনফার্ম করুন
          </span>
          <ArrowRight className="size-4" />
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="আজকের অর্ডার"
          value={String(todayAgg._count)}
          sub={formatBDT(Number(todayAgg._sum.total ?? 0))}
          href="/admin/orders"
        />
        <Stat
          label="এই মাসের বিক্রি"
          value={formatBDT(Number(monthAgg._sum.total ?? 0))}
          sub={`${String(monthAgg._count)}টি অর্ডার`}
        />
        <Stat
          label="কুরিয়ারে আছে"
          value={String(shipped.length)}
          sub={`আদায় বাকি ${formatBDT(codDue)}`}
          href="/admin/orders?status=SHIPPED"
        />
        <Stat
          label="অপেক্ষায় (হোল্ড)"
          value={String(onHold)}
          href="/admin/orders?status=ON_HOLD"
          tone={onHold > 0 ? "warn" : undefined}
        />
      </div>

      {can(user.role, "users:view") ? (
        <Suspense fallback={null}>
          <AccountsStrip since={last30} />
        </Suspense>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="bg-background rounded-xl border p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">গত ৭ দিনের বিক্রি</h2>
            <p className="text-sm" data-testid="week-compare">
              <span className="font-semibold tabular-nums">{formatBDT(weekTotal)}</span>
              {change !== null ? (
                <span
                  className={cn(
                    "ml-2 rounded-full px-2 py-0.5 text-xs font-medium",
                    change >= 0 ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800",
                  )}
                  title={`আগের ৭ দিনে ${formatBDT(prevTotal)} (${String(prevAgg._count)}টি অর্ডার)`}
                >
                  {change >= 0 ? "▲" : "▼"} {String(Math.abs(change))}% আগের সপ্তাহের চেয়ে
                </span>
              ) : (
                <span className="text-muted-foreground ml-2 text-xs">আগের সপ্তাহে বিক্রি নেই</span>
              )}
            </p>
          </div>
          <ul className="mt-3 grid gap-2">
            {days.map((d) => (
              <li
                key={d.start}
                className="grid grid-cols-[3rem_1fr_6rem] items-center gap-2 text-sm"
              >
                <span className="text-muted-foreground">
                  {dayFmt.format(new Date(d.start + BD))}
                </span>
                <span className="bg-muted h-3 overflow-hidden rounded-full" aria-hidden>
                  <span
                    className="bg-primary block h-full rounded-full"
                    style={{ width: `${(d.total / maxDay) * 100}%` }}
                  />
                </span>
                <span className="text-right tabular-nums">
                  {formatBDT(d.total)}
                  <span className="text-muted-foreground text-xs"> ({String(d.count)})</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-background rounded-xl border p-4">
          <h2 className="font-semibold">সর্বশেষ অর্ডার</h2>
          {recent.length === 0 ? (
            <p className="text-muted-foreground mt-3 text-sm">এখনো কোনো অর্ডার নেই।</p>
          ) : (
            <ul className="mt-2 divide-y">
              {recent.map((o) => (
                <li key={o.id}>
                  <Link
                    href={`/admin/orders/${o.id}`}
                    className="flex items-center gap-2 py-2 text-sm"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{o.customerName}</span>
                      <span className="text-muted-foreground text-xs">
                        {timeFmt.format(o.createdAt)}
                      </span>
                    </span>
                    <span
                      className={cn("rounded-full px-2 py-0.5 text-xs", STATUS_STYLE[o.status])}
                    >
                      {STATUS_LABEL[o.status]}
                    </span>
                    <span className="w-20 text-right font-medium">{formatBDT(o.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-background rounded-xl border p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-semibold">বেশি বিক্রি (৩০ দিন)</h2>
            {can(user.role, "reports:view") ? (
              <Link
                href="/admin/reports?tab=products"
                className="text-primary text-sm hover:underline"
              >
                পুরো রিপোর্ট
              </Link>
            ) : null}
          </div>
          {top.length === 0 ? (
            <p className="text-muted-foreground mt-3 text-sm">এখনো বিক্রি হয়নি।</p>
          ) : (
            <ol className="mt-2 grid gap-1.5 text-sm">
              {top.map((t, i) => (
                <li key={t.productName} className="flex gap-2">
                  <span className="text-muted-foreground w-4">{String(i + 1)}</span>
                  <span className="flex-1 truncate">{t.productName}</span>
                  <span className="font-medium">{String(t._sum.quantity ?? 0)}টি</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="bg-background rounded-xl border p-4">
          <h2 className="font-semibold">স্টক প্রায় শেষ</h2>
          {lowStock.length === 0 ? (
            <p className="text-muted-foreground mt-3 text-sm">সব পণ্যে যথেষ্ট স্টক আছে।</p>
          ) : (
            <ul className="mt-2 grid gap-1.5 text-sm">
              {lowStock.map((v) => (
                <li key={v.sku}>
                  <Link
                    href={`/admin/products/${v.product.id}`}
                    className="flex gap-2 hover:underline"
                  >
                    <span className="flex-1 truncate">
                      {v.product.nameBn || v.product.name}
                      <span className="text-muted-foreground"> · {v.label || v.sku}</span>
                    </span>
                    <span
                      className={cn(
                        "font-semibold",
                        v.stock === 0 ? "text-destructive" : "text-amber-700",
                      )}
                    >
                      {v.stock === 0 ? "শেষ" : `${String(v.stock)}টি`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/** নতুন কাস্টমার অ্যাকাউন্ট আর বন্ধ অ্যাকাউন্ট — ইউজার পেজে নিয়ে যায় */
async function AccountsStrip({ since }: { since: Date }) {
  const [fresh, blocked] = await Promise.all([
    prisma.user.count({ where: { role: "CUSTOMER", createdAt: { gte: since } } }),
    prisma.user.count({ where: { isBlocked: true, anonymizedAt: null } }),
  ]);
  return (
    <Link
      href="/admin/users?f=customers"
      className="bg-background hover:border-foreground/30 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-xl border px-4 py-3 text-sm"
    >
      <span>
        গত ৩০ দিনে নতুন কাস্টমার অ্যাকাউন্ট{" "}
        <span className="font-semibold tabular-nums">{String(fresh)}</span>
      </span>
      <span className="text-muted-foreground">
        লগইন বন্ধ <span className="font-medium tabular-nums">{String(blocked)}</span>
      </span>
    </Link>
  );
}
