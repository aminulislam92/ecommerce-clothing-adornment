import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, MessageCircle, Phone, Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { formatBDT } from "@/lib/format";
import { getSite } from "@/lib/catalog";
import { findDistrict } from "@/data/bd-districts";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { deleteIncomplete } from "@/actions/admin/incomplete";
import { IncompleteFollow } from "@/components/admin/incomplete-follow";
import { INCOMPLETE_STATUS, OPEN_STATUSES, cleanupIncomplete } from "@/lib/recovery";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "অসম্পূর্ণ অর্ডার" };

export default function IncompletePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <>
      <Link
        href="/admin/orders"
        className="text-muted-foreground mb-2 inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> সব অর্ডার
      </Link>
      <PageHeader
        title="অসম্পূর্ণ অর্ডার"
        description="চেকআউটে ফোন নম্বর দিয়েছেন বা লগইন করে কার্টে রেখেছেন কিন্তু অর্ডার শেষ করেননি। ফোন করে জিজ্ঞেস করলে অনেকেই অর্ডার দেন।"
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <List searchParams={searchParams} />
      </Suspense>
    </>
  );
}

type DraftItem = { title: string; variantInfo: string | null; quantity: number; price: number };
const timeFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});

/** ৫ মিনিটের পুরনো — এখনো টাইপ করছেন এমন কাস্টমারকে বাদ রাখতে */
function draftWindow() {
  const now = Date.now();
  return { settled: new Date(now - 5 * 60 * 1000), month: new Date(now - 30 * 864e5) };
}

const FILTERS = [
  { key: "open", label: "ফলো-আপ বাকি" },
  { key: "converted", label: "অর্ডার হয়েছে" },
  { key: "lost", label: "আগ্রহী নন" },
] as const;

const BADGE: Record<string, string> = {
  NEW: "bg-sky-100 text-sky-900",
  CALLED: "bg-amber-100 text-amber-950",
  NO_ANSWER: "bg-rose-100 text-rose-900",
  CONVERTED: "bg-emerald-100 text-emerald-900",
  NOT_INTERESTED: "bg-muted text-muted-foreground",
};

async function List({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("orders:view");
  const sp = await searchParams;
  const f = FILTERS.find((x) => x.key === sp.f)?.key ?? "open";
  const { settled, month } = draftWindow();
  await cleanupIncomplete();
  const where =
    f === "open"
      ? {
          status: { in: [...OPEN_STATUSES] },
          // সদ্য টাইপ করছেন এমনদের বাদ — তবে স্টাফ যেটায় হাত দিয়েছেন সেটা থাকবে
          OR: [{ updatedAt: { lt: settled } }, { handledById: { not: null } }],
        }
      : f === "converted"
        ? { status: "CONVERTED" }
        : { status: "NOT_INTERESTED" };
  const [drafts, site, stats, smsCount] = await Promise.all([
    prisma.incompleteCheckout.findMany({ where, orderBy: { updatedAt: "desc" }, take: 100 }),
    getSite(),
    prisma.incompleteCheckout.groupBy({
      by: ["status"],
      where: { createdAt: { gt: month } },
      _count: { _all: true },
    }),
    prisma.incompleteCheckout.count({ where: { smsSentAt: { gt: month } } }),
  ]);
  const handlerIds = [...new Set(drafts.map((d) => d.handledById).filter(Boolean))] as string[];
  const orderIds = drafts.map((d) => d.convertedOrderId).filter(Boolean) as string[];
  const [handlers, orders] = await Promise.all([
    handlerIds.length
      ? prisma.user.findMany({
          where: { id: { in: handlerIds } },
          select: { id: true, name: true },
        })
      : [],
    orderIds.length
      ? prisma.order.findMany({
          where: { id: { in: orderIds } },
          select: { id: true, orderNumber: true },
        })
      : [],
  ]);
  const handlerName = new Map(handlers.map((h) => [h.id, h.name]));
  const orderNo = new Map(orders.map((o) => [o.id, o.orderNumber]));
  const canUpdate = can(user.role, "orders:update");
  const total = stats.reduce((n, x) => n + x._count._all, 0);
  const converted = stats.find((x) => x.status === "CONVERTED")?._count._all ?? 0;
  const num = (v: number) => v.toLocaleString("bn-BD");

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-3 gap-2">
        {[
          ["গত ৩০ দিনে", num(total)],
          [
            "অর্ডার হয়েছে",
            total ? `${num(converted)} (${num(Math.round((converted / total) * 100))}%)` : "—",
          ],
          ["রিকভারি SMS", num(smsCount)],
        ].map(([label, value]) => (
          <div key={label} className="bg-background rounded-xl border p-3">
            <p className="text-muted-foreground text-xs">{label}</p>
            <p className="mt-0.5 font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      <nav aria-label="অবস্থা" className="flex flex-wrap gap-2">
        {FILTERS.map((x) => (
          <Link
            key={x.key}
            href={
              x.key === "open" ? "/admin/orders/incomplete" : `/admin/orders/incomplete?f=${x.key}`
            }
            aria-current={f === x.key ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              f === x.key
                ? "bg-primary text-primary-foreground border-transparent"
                : "bg-background",
            )}
          >
            {x.label}
          </Link>
        ))}
      </nav>
      {drafts.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
          {f === "open" ? "এখন ফলো-আপ বাকি এমন কিছু নেই।" : "এখানে কিছু নেই।"}
        </p>
      ) : (
        <ul className="grid gap-2">
          {drafts.map((d) => {
            const items = d.items as DraftItem[];
            const place = [d.area, d.district ? findDistrict(d.district)?.nameBn : null]
              .filter(Boolean)
              .join(", ");
            const msg = `আসসালামু আলাইকুম${d.name ? ` ${d.name}` : ""}, ${site.name} থেকে বলছি। আপনি ${items[0]?.title ?? "পণ্য"} অর্ডার করতে চেয়েছিলেন — কোনো সমস্যা হয়েছে? আমরা অর্ডারটি নিয়ে নিতে পারি।`;
            const open = d.status !== "CONVERTED";
            return (
              <li key={d.id} className="bg-background grid gap-3 rounded-xl border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                      {d.name || "নাম দেননি"}
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-medium",
                          BADGE[d.status],
                        )}
                      >
                        {INCOMPLETE_STATUS[d.status] ?? d.status}
                      </span>
                      {d.source === "cart" ? (
                        <span className="bg-muted rounded-full px-2 py-0.5 text-xs font-normal">
                          কার্টে রেখে গেছেন
                        </span>
                      ) : null}
                    </p>
                    <p className="text-muted-foreground text-sm">
                      {d.phone}
                      {place ? ` · ${place}` : ""}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {timeFmt.format(d.updatedAt)}
                      {d.smsSentAt ? " · রিকভারি SMS গেছে" : ""}
                      {d.handledById
                        ? ` · ${handlerName.get(d.handledById) ?? "স্টাফ"}${d.handledAt ? `, ${timeFmt.format(d.handledAt)}` : ""}`
                        : ""}
                    </p>
                  </div>
                  <span className="font-semibold">{formatBDT(d.subtotal)}</span>
                </div>
                <ul className="bg-shelf grid gap-0.5 rounded-lg p-2 text-sm">
                  {items.map((i, n) => (
                    <li key={n}>
                      {i.title}
                      {i.variantInfo ? (
                        <span className="text-muted-foreground"> · {i.variantInfo}</span>
                      ) : null}{" "}
                      × {i.quantity}
                    </li>
                  ))}
                </ul>
                {!open ? (
                  <p className="text-sm">
                    {d.convertedOrderId && orderNo.get(d.convertedOrderId) ? (
                      <Link
                        href={`/admin/orders/${d.convertedOrderId}`}
                        className="text-primary font-medium underline-offset-4 hover:underline"
                      >
                        অর্ডার {orderNo.get(d.convertedOrderId)} দেখুন
                      </Link>
                    ) : (
                      "অর্ডার হয়েছে"
                    )}
                  </p>
                ) : (
                  <>
                    {canUpdate ? (
                      <IncompleteFollow id={d.id} status={d.status} note={d.note} />
                    ) : d.note ? (
                      <p className="text-sm">নোট: {d.note}</p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`tel:${d.phone}`}
                        className="bg-primary text-primary-foreground inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium"
                      >
                        <Phone className="size-4" /> ফোন
                      </a>
                      <a
                        href={`https://wa.me/88${d.phone}?text=${encodeURIComponent(msg)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium"
                      >
                        <MessageCircle className="size-4" /> WhatsApp
                      </a>
                      {canUpdate ? (
                        <>
                          <Link
                            href={`/admin/orders/new?from=${d.id}`}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium"
                          >
                            <Plus className="size-4" /> অর্ডার তুলুন
                          </Link>
                          <span className="ml-auto">
                            <ConfirmDelete
                              title="তালিকা থেকে সরাবেন?"
                              description="ভুয়া বা পরীক্ষার এন্ট্রি হলে সরিয়ে দিন। আগ্রহী না হলে উপরের বোতাম চাপুন — হিসাবে থাকে।"
                              action={deleteIncomplete.bind(null, d.id)}
                            />
                          </span>
                        </>
                      ) : null}
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
