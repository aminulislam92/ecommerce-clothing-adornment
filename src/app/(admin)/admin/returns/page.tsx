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

export const metadata: Metadata = { title: "রিটার্ন" };

export default function ReturnsPage() {
  return (
    <>
      <PageHeader
        title="রিটার্ন"
        description="কুরিয়ার যে পার্সেল ফেরত দিচ্ছে — হাতে পেয়ে মিলিয়ে রিসিভ করুন, তখন পণ্য স্টকে ফিরবে।"
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Returns />
      </Suspense>
    </>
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
