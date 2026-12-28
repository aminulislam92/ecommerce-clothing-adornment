import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requirePermission } from "@/lib/dal";
import { dhakaToday } from "@/lib/expenses";
import { courierLabel, unsettledOrders } from "@/lib/couriers";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { SettlementForm } from "@/components/admin/settlement-form";

export const metadata: Metadata = { title: "কুরিয়ারের টাকা বুঝে নিন" };
type SP = Record<string, string | string[] | undefined>;
const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Dhaka",
});

export default function SettlePage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Settle searchParams={searchParams} />
    </Suspense>
  );
}

async function Settle({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("couriers:manage");
  const sp = await searchParams;
  const courier = typeof sp.courier === "string" ? sp.courier.slice(0, 40) : "";
  const rows = courier ? await unsettledOrders(courier) : [];
  const name = courierLabel(courier);
  return (
    <>
      <PageHeader
        title={`${name} — টাকা বুঝে নিন`}
        description="কুরিয়ার যে টাকা পাঠিয়েছে, তা কোন কোন ডেলিভারির — মিলিয়ে রাখুন। বাকিগুলো পাওনা হিসেবে থাকবে।"
      />
      {rows.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
          {name}-এর কাছে এখন কোনো ডেলিভারির টাকা পাওনা নেই।{" "}
          <Link href="/admin/couriers" className="text-primary underline">
            কুরিয়ারে ফিরুন
          </Link>
        </p>
      ) : (
        <SettlementForm
          courier={courier}
          courierName={name}
          today={dhakaToday()}
          orders={rows.map((r) => ({
            id: r.id,
            orderNumber: r.orderNumber,
            customerName: r.customerName,
            trackingId: r.trackingId ?? r.consignmentId,
            amount: r.amount,
            delivered: r.since
              ? new Date(r.since.getTime() + 6 * 3600e3).toISOString().slice(0, 10)
              : "",
            deliveredLabel: r.since ? dateFmt.format(r.since) : "—",
          }))}
        />
      )}
    </>
  );
}
