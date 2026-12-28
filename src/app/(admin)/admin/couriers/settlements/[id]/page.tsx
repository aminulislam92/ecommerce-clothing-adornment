import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { formatBDT } from "@/lib/format";
import { SETTLE_METHOD_LABEL, courierLabel } from "@/lib/couriers";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { DeleteSettlementButton } from "@/components/admin/settlement-form";

export const metadata: Metadata = { title: "টাকা বুঝে নেওয়া" };
const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export default function SettlementPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("couriers:manage");
  const { id } = await params;
  const s = await prisma.courierSettlement.findUnique({
    where: { id },
    include: {
      orders: {
        orderBy: { deliveredAt: "asc" },
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          courierTrackingId: true,
          total: true,
          advancePaid: true,
          paymentMethod: true,
        },
      },
    },
  });
  if (!s) notFound();
  const fees = Number(s.deliveryFee) + Number(s.codFee) + Number(s.returnFee);
  const should = Number(s.expected) - fees;
  const diff = Number(s.received) - should;
  const line = (label: string, v: number, strong = false) => (
    <div className={cn("flex justify-between gap-3", strong && "font-semibold")}>
      <span>{label}</span>
      <span className="tabular-nums">{formatBDT(v)}</span>
    </div>
  );
  return (
    <>
      <PageHeader
        title={`${courierLabel(s.courier)} — ${dateFmt.format(s.date)}`}
        description={`${s.number}${s.reference ? ` · কুরিয়ারের নম্বর ${s.reference}` : ""}${s.method ? ` · ${SETTLE_METHOD_LABEL[s.method] ?? s.method}` : ""}`}
        actions={<DeleteSettlementButton id={s.id} />}
      />
      <div className="grid max-w-3xl gap-6">
        <section className="bg-background grid gap-1.5 rounded-xl border p-4 text-sm">
          {line(
            `${s.orders.length.toLocaleString("bn-BD")}টি অর্ডারে কাস্টমার দিয়েছেন`,
            Number(s.expected),
          )}
          {Number(s.deliveryFee) ? line("− ডেলিভারি চার্জ", Number(s.deliveryFee)) : null}
          {Number(s.codFee) ? line("− COD চার্জ", Number(s.codFee)) : null}
          {Number(s.returnFee) ? line("− ফেরত চার্জ", Number(s.returnFee)) : null}
          {line("আসার কথা", should, true)}
          {line("এল", Number(s.received), true)}
          <p className={cn("font-medium", diff < -10 ? "text-destructive" : "text-emerald-700")}>
            {Math.abs(diff) <= 10
              ? "হিসাব মিলেছে"
              : diff < 0
                ? `${formatBDT(-diff)} কম এসেছে`
                : `${formatBDT(diff)} বেশি এসেছে`}
          </p>
          {s.note ? <p className="text-muted-foreground">{s.note}</p> : null}
          {s.receipt ? (
            <a href={s.receipt} target="_blank" rel="noreferrer" className="text-primary underline">
              রসিদ দেখুন
            </a>
          ) : null}
        </section>
        <section className="bg-background overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground border-b text-left">
              <tr>
                <th className="px-3 py-2 font-normal">অর্ডার</th>
                <th className="px-3 py-2 font-normal">ট্র্যাকিং</th>
                <th className="px-3 py-2 text-right font-normal">কাস্টমার দিয়েছেন</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {s.orders.map((o) => (
                <tr key={o.id}>
                  <td className="px-3 py-2">
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="font-mono underline-offset-4 hover:underline"
                    >
                      {o.orderNumber}
                    </Link>
                    <span className="text-muted-foreground block text-xs">{o.customerName}</span>
                  </td>
                  <td className="px-3 py-2 text-xs">{o.courierTrackingId ?? "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatBDT(
                      o.paymentMethod === "COD"
                        ? Math.max(0, Number(o.total) - Number(o.advancePaid))
                        : 0,
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
