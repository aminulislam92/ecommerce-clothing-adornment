import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { formatBDT } from "@/lib/format";
import { courierLabel } from "@/lib/couriers";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "টাকা বুঝে নেওয়ার খাতা" };
const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export default function SettlementsPage() {
  return (
    <>
      <PageHeader
        title="টাকা বুঝে নেওয়ার খাতা"
        description="কোন কুরিয়ার কবে কত টাকা দিল, কোন অর্ডারগুলোর।"
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  await requirePermission("couriers:manage");
  const rows = await prisma.courierSettlement.findMany({
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 200,
    include: { _count: { select: { orders: true } } },
  });
  if (!rows.length)
    return (
      <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
        এখনো কিছু লেখা হয়নি। কুরিয়ার পাতায় &ldquo;টাকা বুঝে নিন&rdquo; চাপুন।
      </p>
    );
  return (
    <div className="bg-background overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="text-muted-foreground border-b text-left">
          <tr>
            <th className="px-3 py-2 font-normal">তারিখ</th>
            <th className="px-3 py-2 font-normal">কুরিয়ার</th>
            <th className="px-3 py-2 text-right font-normal">অর্ডার</th>
            <th className="px-3 py-2 text-right font-normal">কাস্টমার দিয়েছেন</th>
            <th className="px-3 py-2 text-right font-normal">চার্জ</th>
            <th className="px-3 py-2 text-right font-normal">এল</th>
            <th className="px-3 py-2 text-right font-normal">পার্থক্য</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => {
            const fees = Number(r.deliveryFee) + Number(r.codFee) + Number(r.returnFee);
            const diff = Number(r.received) - (Number(r.expected) - fees);
            return (
              <tr key={r.id}>
                <td className="px-3 py-2 whitespace-nowrap">
                  <Link
                    href={`/admin/couriers/settlements/${r.id}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {dateFmt.format(r.date)}
                  </Link>
                  <span className="text-muted-foreground block font-mono text-xs">{r.number}</span>
                </td>
                <td className="px-3 py-2">{courierLabel(r.courier)}</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {r._count.orders.toLocaleString("bn-BD")}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatBDT(Number(r.expected))}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{formatBDT(fees)}</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatBDT(Number(r.received))}
                </td>
                <td
                  className={cn(
                    "px-3 py-2 text-right tabular-nums",
                    diff < -10 && "text-destructive",
                  )}
                >
                  {Math.abs(diff) <= 10 ? "মিলেছে" : formatBDT(diff)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
