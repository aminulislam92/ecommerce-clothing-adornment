import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import {
  RETURN_TONE,
  REFUND_METHOD_LABEL,
  RETURN_REASON_LABEL,
  RETURN_STATUS_LABEL,
  RETURN_TYPE_LABEL,
} from "@/lib/returns";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { ReceiveCustomerReturn, RefundForm, ReturnActions } from "@/components/admin/return-forms";

export const metadata: Metadata = { title: "ফেরত / বদল" };
const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});
const n = (v: number) => v.toLocaleString("bn-BD");
const tk = (v: number) => `৳${n(Math.round(v))}`;

export default function ReturnPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("orders:view");
  const { id } = await params;
  const r = await prisma.orderReturn.findUnique({
    where: { id },
    include: {
      items: true,
      order: { select: { id: true, orderNumber: true, customerName: true, customerPhone: true } },
      exchangeOrder: { select: { id: true, orderNumber: true } },
    },
  });
  if (!r) notFound();
  const canUpdate = can(user.role, "orders:update");
  const value = r.items.reduce((s, i) => s + i.quantity * Number(i.unitPrice), 0);
  const refunded = Number(r.refundAmount);

  return (
    <>
      <PageHeader
        title={`${r.type === "EXCHANGE" ? "বদল" : "ফেরত"} ${r.number}`}
        description={`${r.order.customerName} · ${r.order.customerPhone} · ${dateFmt.format(r.createdAt)}`}
        actions={
          <span
            className={cn("rounded-full px-2 py-0.5 text-xs font-medium", RETURN_TONE[r.status])}
          >
            {RETURN_STATUS_LABEL[r.status]}
          </span>
        }
      />
      <div className="grid max-w-3xl gap-6">
        <section className="bg-background grid gap-2 rounded-xl border p-4 text-sm">
          <p>
            <span className="text-muted-foreground">ধরন:</span> {RETURN_TYPE_LABEL[r.type]}
          </p>
          <p>
            <span className="text-muted-foreground">কারণ:</span>{" "}
            {RETURN_REASON_LABEL[r.reason] ?? r.reason}
            {r.note ? ` — ${r.note}` : ""}
          </p>
          <p>
            <span className="text-muted-foreground">আগের অর্ডার:</span>{" "}
            <Link
              href={`/admin/orders/${r.order.id}`}
              className="text-primary underline-offset-4 hover:underline"
            >
              {r.order.orderNumber}
            </Link>
          </p>
          {Number(r.shippingCost) ? (
            <p>
              <span className="text-muted-foreground">ফেরত আনার খরচ:</span>{" "}
              {tk(Number(r.shippingCost))}
            </p>
          ) : null}
          <ul className="bg-shelf mt-2 grid gap-1 rounded-lg p-2">
            {r.items.map((i) => (
              <li key={i.id} className="flex justify-between gap-2">
                <span>
                  {i.title}
                  {i.label ? (
                    <span className="text-muted-foreground"> · {i.label}</span>
                  ) : null} × {n(i.quantity)}
                </span>
                <span className="flex items-center gap-2">
                  {i.condition ? (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs",
                        i.condition === "RESELLABLE"
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-rose-100 text-rose-900",
                      )}
                    >
                      {i.condition === "RESELLABLE" ? "স্টকে উঠেছে" : "নষ্ট"}
                    </span>
                  ) : null}
                  <span className="tabular-nums">{tk(i.quantity * Number(i.unitPrice))}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {canUpdate && r.status === "REQUESTED" ? (
          <section className="bg-background grid gap-3 rounded-xl border p-4">
            <h2 className="font-semibold">পণ্য হাতে এসেছে?</h2>
            <p className="text-muted-foreground text-sm">
              ভালো অবস্থার পণ্য স্টকে ফিরবে, নষ্টগুলো উঠবে না।
            </p>
            <ReceiveCustomerReturn
              returnId={r.id}
              items={r.items.map((i) => ({
                id: i.id,
                title: i.title,
                label: i.label,
                quantity: i.quantity,
              }))}
            />
          </section>
        ) : null}

        {r.type === "RETURN" && r.status !== "CANCELLED" ? (
          <section className="bg-background grid gap-3 rounded-xl border p-4">
            <h2 className="font-semibold">টাকা ফেরত</h2>
            {refunded ? (
              <p className="text-sm">
                {tk(refunded)} {REFUND_METHOD_LABEL[r.refundMethod ?? ""] ?? ""}-এ ফেরত দেওয়া হয়েছে
                {r.refundedAt ? ` (${dateFmt.format(r.refundedAt)})` : ""}
              </p>
            ) : canUpdate ? (
              <RefundForm returnId={r.id} suggested={value} />
            ) : (
              <p className="text-muted-foreground text-sm">এখনো ফেরত দেওয়া হয়নি</p>
            )}
          </section>
        ) : null}

        {r.type === "EXCHANGE" && r.status !== "CANCELLED" ? (
          <section className="bg-background grid gap-3 rounded-xl border p-4">
            <h2 className="font-semibold">বদলের অর্ডার</h2>
            {r.exchangeOrder ? (
              <p className="text-sm">
                নতুন অর্ডার{" "}
                <Link
                  href={`/admin/orders/${r.exchangeOrder.id}`}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {r.exchangeOrder.orderNumber}
                </Link>{" "}
                তোলা হয়েছে
              </p>
            ) : canUpdate ? (
              <>
                <p className="text-muted-foreground text-sm">
                  কাস্টমার যে সাইজ/রঙ চান, সেটা দিয়ে নতুন অর্ডার তুলুন — ঠিকানা আগে থেকে বসানো থাকবে।
                </p>
                <Button
                  nativeButton={false}
                  className="w-fit"
                  render={<Link href={`/admin/orders/new?exchange=${r.id}`} />}
                >
                  বদলের অর্ডার তুলুন
                </Button>
              </>
            ) : null}
          </section>
        ) : null}

        {canUpdate ? <ReturnActions returnId={r.id} status={r.status} /> : null}
      </div>
    </>
  );
}
