import type { Metadata } from "next";
import { isDemo } from "@/lib/demo";
import Link from "next/link";
import { Suspense } from "react";
import { Phone, Plus, Tag } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import type { OrderStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { formatBDT } from "@/lib/format";
import { getPage, getParam, paginate, PAGE_SIZE } from "@/lib/admin-query";
import { ORDER_STATUSES, STATUS_LABEL, STATUS_STYLE } from "@/lib/order-status";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { SearchForm } from "@/components/admin/search-form";
import { Pager } from "@/components/admin/pager";
import { OrderBulkProvider, OrderCheckbox } from "@/components/admin/order-bulk";
import { can } from "@/lib/permissions";
import { expireUnpaidOnline } from "@/lib/payment/online";
import { getIntegrations, isPathaoReady, isSteadfastReady } from "@/lib/integrations";
import { COURIER_LABEL, courierStatusLabel } from "@/lib/courier/types";

export const metadata: Metadata = { title: "অর্ডার" };

export default function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});

const fiveMinutesAgo = () => new Date(Date.now() - 5 * 60 * 1000);

async function Orders({
  searchParams,
}: {
  searchParams: PageProps<"/admin/orders">["searchParams"];
}) {
  const user = await requirePermission("orders:view");
  const canUpdate = can(user.role, "orders:update");
  // পেমেন্ট না করা পুরনো অনলাইন অর্ডার বাতিল করে স্টক ছাড়া
  await expireUnpaidOnline().catch(() => {});
  const sp = await searchParams;
  const q = getParam(sp, "q");
  const statusParam = getParam(sp, "status");
  const status = (ORDER_STATUSES as string[]).includes(statusParam)
    ? (statusParam as OrderStatus)
    : null;
  const page = getPage(sp);

  const search: Prisma.OrderWhereInput = q
    ? {
        OR: [
          { orderNumber: { contains: q.toUpperCase() } },
          { customerPhone: { contains: q.replace(/\D/g, "") || q } },
          { customerName: { contains: q, mode: "insensitive" } },
        ],
      }
    : {};
  const where: Prisma.OrderWhereInput = { ...search, ...(status ? { status } : {}) };

  const [total, orders, counts, incomplete, integ] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...paginate(page),
      include: { _count: { select: { items: true } } },
    }),
    prisma.order.groupBy({ by: ["status"], where: search, _count: { _all: true } }),
    prisma.incompleteCheckout.count({
      where: {
        updatedAt: { lt: fiveMinutesAgo() },
        status: { in: ["NEW", "CALLED", "NO_ANSWER"] },
      },
    }),
    getIntegrations(),
  ]);
  const countOf = (s: OrderStatus) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const all = counts.reduce((n, c) => n + c._count._all, 0);
  const tabHref = (s: string | null) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (s) p.set("status", s);
    return `/admin/orders${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="অর্ডার"
        description="নতুন অর্ডারে ফোন করে কনফার্ম করুন, তারপর কুরিয়ারে দিন।"
        actions={
          <Link
            href="/admin/orders/new"
            className="bg-primary text-primary-foreground inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium"
          >
            <Plus className="size-4" /> নতুন অর্ডার
          </Link>
        }
      />
      <SearchForm placeholder="ফোন, নাম বা অর্ডার নম্বর" defaultValue={q}>
        {status ? <input type="hidden" name="status" value={status} /> : null}
      </SearchForm>

      <nav aria-label="অবস্থা অনুযায়ী" className="-mx-4 mb-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          {[null, ...ORDER_STATUSES].map((s) => {
            const active = s === status;
            return (
              <li key={s ?? "all"}>
                <Link
                  href={tabHref(s)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm whitespace-nowrap",
                    active
                      ? "bg-primary text-primary-foreground border-transparent"
                      : "bg-background",
                  )}
                >
                  {s ? STATUS_LABEL[s] : "সব"}
                  <span className={cn("text-xs", active ? "opacity-80" : "text-muted-foreground")}>
                    {s ? countOf(s) : all}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {incomplete > 0 ? (
        <Link
          href="/admin/orders/incomplete"
          className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-950"
        >
          <span>
            <span className="font-semibold">{incomplete}জন</span> চেকআউটে নম্বর দিয়ে অর্ডার শেষ করেননি
            — ফোন করুন
          </span>
          <span aria-hidden>→</span>
        </Link>
      ) : null}

      {status && ["CONFIRMED", "PROCESSING"].includes(status) && total > 0 ? (
        <Link
          href={`/admin/labels?status=${status}`}
          target="_blank"
          className="mb-3 inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium"
        >
          <Tag className="size-4" /> {total}টি অর্ডারের কুরিয়ার লেবেল প্রিন্ট
        </Link>
      ) : null}

      {orders.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
          {q || status
            ? "এই খোঁজে কোনো অর্ডার নেই।"
            : "এখনো কোনো অর্ডার আসেনি। ওয়েবসাইট থেকে অর্ডার এলে এখানে দেখাবে।"}
        </p>
      ) : (
        <OrderBulkProvider
          allIds={orders.map((o) => o.id)}
          canUpdate={canUpdate}
          courier={{
            id: integ.defaultCourier,
            label: COURIER_LABEL[integ.defaultCourier],
            ready:
              isDemo() ||
              (integ.defaultCourier === "steadfast"
                ? isSteadfastReady(integ)
                : isPathaoReady(integ)),
          }}
        >
          <ul className="grid gap-2">
            {orders.map((o) => {
              const addr = o.shippingAddress as { district?: string; area?: string };
              return (
                <li
                  key={o.id}
                  className="bg-background hover:border-foreground/30 relative flex items-start gap-3 rounded-xl border p-3"
                >
                  {canUpdate ? <OrderCheckbox id={o.id} label={o.orderNumber} /> : null}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/orders/${o.id}`}
                        className="font-semibold after:absolute after:inset-0"
                      >
                        {o.customerName}
                      </Link>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-medium",
                          STATUS_STYLE[o.status],
                        )}
                      >
                        {STATUS_LABEL[o.status]}
                      </span>
                      {o.paymentMethod === "SSLCOMMERZ" ? (
                        o.paymentStatus === "PAID" ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-900">
                            অনলাইনে পরিশোধিত
                          </span>
                        ) : o.status === "PENDING" ? (
                          <span className="rounded-full px-2 py-0.5 text-xs text-amber-900 ring-1 ring-amber-300">
                            পেমেন্টের অপেক্ষায়
                          </span>
                        ) : null
                      ) : null}
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-sm">
                      {o.customerPhone} · {[addr.area, addr.district].filter(Boolean).join(", ")}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      {o.orderNumber} · {o._count.items}টি পণ্য · {dateFmt.format(o.createdAt)}
                    </p>
                    {o.courierName ? (
                      <p className="mt-0.5 text-xs text-violet-800">
                        {COURIER_LABEL[o.courierName as "steadfast" | "pathao"] ?? o.courierName}
                        {o.courierTrackingId ? ` · ${o.courierTrackingId}` : ""} ·{" "}
                        {courierStatusLabel(o.courierStatus)}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="font-semibold">{formatBDT(o.total)}</span>
                    <a
                      href={`tel:${o.customerPhone}`}
                      aria-label={`${o.customerName}-কে ফোন করুন`}
                      className="relative z-10 grid size-9 place-items-center rounded-full border"
                    >
                      <Phone className="size-4" />
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        </OrderBulkProvider>
      )}
      <Pager
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        searchParams={{ ...(q ? { q } : {}), ...(status ? { status } : {}) }}
      />
    </>
  );
}
