import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { Prisma } from "@/generated/prisma/client";
import type { OrderStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { getSite } from "@/lib/catalog";
import { formatBDT } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/order-status";
import { PrintButton } from "@/components/admin/print-button";

export const metadata: Metadata = { title: "কুরিয়ার লেবেল", robots: { index: false } };

// ৩ ইঞ্চি (৭৬mm) থার্মাল প্রিন্টারের লেবেল — প্রতিটি অর্ডার আলাদা পাতায়।
// ?ids=a,b  অথবা  ?status=CONFIRMED (প্যাক করার দিনের সব অর্ডার একসাথে)
export default function LabelsPage({ searchParams }: PageProps<"/admin/labels">) {
  return (
    <div className="bg-muted/40 min-h-screen py-6 print:bg-white print:py-0">
      {/* ৩×৪ ইঞ্চি (৭৬×১০১mm) থার্মাল লেবেল — গ্লোবাল A4 নিয়মের বদলে এই পেজে */}
      <style>{"@page { size: 76mm 101mm; margin: 2mm; }"}</style>
      <Suspense fallback={null}>
        <Labels searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const PRINTABLE: OrderStatus[] = ["PENDING", "ON_HOLD", "CONFIRMED", "PROCESSING", "SHIPPED"];
const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Dhaka",
});

async function Labels({
  searchParams,
}: {
  searchParams: PageProps<"/admin/labels">["searchParams"];
}) {
  await requirePermission("orders:view");
  const sp = await searchParams;
  const ids = typeof sp.ids === "string" ? sp.ids.split(",").filter(Boolean).slice(0, 100) : [];
  const status =
    typeof sp.status === "string" && (PRINTABLE as string[]).includes(sp.status)
      ? (sp.status as OrderStatus)
      : null;
  const where: Prisma.OrderWhereInput = ids.length
    ? { id: { in: ids } }
    : status
      ? { status }
      : { id: "__none__" };
  const [orders, site] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "asc" },
      take: 100,
      include: { items: true },
    }),
    getSite(),
  ]);

  return (
    <>
      <div className="mx-auto mb-4 flex max-w-md items-center justify-between gap-3 px-4 print:hidden">
        <Link href="/admin/orders" className="text-muted-foreground text-sm">
          ← অর্ডার
        </Link>
        <span className="text-sm">
          {orders.length}টি লেবেল{status ? ` (${STATUS_LABEL[status]})` : ""}
        </span>
        {orders.length ? <PrintButton /> : null}
      </div>
      {orders.length === 0 ? (
        <p className="text-muted-foreground mx-auto max-w-md rounded-xl border border-dashed bg-white p-8 text-center text-sm print:hidden">
          প্রিন্ট করার মতো কোনো অর্ডার নেই।
        </p>
      ) : null}
      <div className="mx-auto grid max-w-[76mm] gap-4 print:block print:max-w-none">
        {orders.map((o) => {
          const addr = o.shippingAddress as { address?: string; area?: string; district?: string };
          const collect =
            o.paymentStatus === "PAID" ? 0 : Math.max(0, Number(o.total) - Number(o.advancePaid));
          const pieces = o.items.reduce((s, i) => s + i.quantity, 0);
          return (
            <article
              key={o.id}
              className="courier-label w-[76mm] bg-white p-3 text-[11px] leading-snug text-black shadow-sm print:w-full print:p-0 print:shadow-none"
            >
              <header className="flex items-start justify-between gap-2 border-b border-black pb-1.5">
                <div>
                  <p className="text-[13px] font-bold">{site.name}</p>
                  {site.phone ? <p>{site.phone}</p> : null}
                </div>
                <div className="text-right">
                  <p className="font-bold">{o.orderNumber}</p>
                  <p>{dateFmt.format(o.createdAt)}</p>
                </div>
              </header>
              <section className="border-b border-black py-1.5">
                <p className="text-[10px] font-semibold">প্রাপক</p>
                <p className="text-[14px] font-bold">{o.customerName}</p>
                <p className="text-[15px] font-bold tracking-wide">{o.customerPhone}</p>
                <p>{[addr.address, addr.area].filter(Boolean).join(", ")}</p>
                <p className="font-bold">{addr.district}</p>
              </section>
              <section className="flex items-center justify-between border-b border-black py-1.5">
                <span className="font-semibold">
                  {collect === 0 ? "পরিশোধিত" : "ক্যাশ অন ডেলিভারি"}
                </span>
                <span className="text-[20px] font-extrabold">{formatBDT(collect)}</span>
              </section>
              <section className="py-1.5">
                <p className="font-semibold">{pieces}টি পণ্য</p>
                <ul>
                  {o.items.slice(0, 4).map((i) => (
                    <li key={i.id} className="truncate">
                      {i.productName}
                      {i.variantInfo ? ` (${i.variantInfo})` : ""} × {i.quantity}
                    </li>
                  ))}
                  {o.items.length > 4 ? <li>আরো {o.items.length - 4}টি…</li> : null}
                </ul>
                {o.note ? (
                  <p className="mt-1 border border-black p-1 font-semibold">নোট: {o.note}</p>
                ) : null}
              </section>
            </article>
          );
        })}
      </div>
    </>
  );
}
