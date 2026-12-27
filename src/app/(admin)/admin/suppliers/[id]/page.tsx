import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { PAYMENT_METHOD_LABEL } from "@/lib/purchases";
import { supplierBalances } from "@/lib/supplier-balance";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { PurchaseBadge } from "@/components/admin/purchase-badge";
import { DeletePaymentButton, PaymentForm, SupplierForm } from "@/components/admin/purchase-forms";

export const metadata: Metadata = { title: "সাপ্লায়ার" };
const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});
const tk = (v: number) => `৳${Math.round(v).toLocaleString("bn-BD")}`;

export default function SupplierPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("purchases:manage");
  const { id } = await params;
  const [s, balances] = await Promise.all([
    prisma.supplier.findUnique({
      where: { id },
      include: {
        purchases: { orderBy: { createdAt: "desc" }, take: 50 },
        payments: {
          orderBy: { paidAt: "desc" },
          take: 50,
          include: { purchase: { select: { id: true, number: true } } },
        },
      },
    }),
    supplierBalances([id]),
  ]);
  if (!s) notFound();
  const b = balances.get(id) ?? { purchased: 0, paid: 0, due: 0 };
  const open = s.purchases.filter((p) => ["ORDERED", "PARTIAL", "RECEIVED"].includes(p.status));

  return (
    <>
      <PageHeader
        title={s.name}
        description={[s.phone, s.address].filter(Boolean).join(" · ") || "সাপ্লায়ার"}
        actions={
          <Button
            nativeButton={false}
            render={<Link href={`/admin/purchases/new?supplier=${s.id}`} />}
          >
            <Plus /> এই সাপ্লায়ার থেকে ক্রয়
          </Button>
        }
      />
      <div className="grid gap-6">
        <div className="grid grid-cols-3 gap-2">
          {[
            ["মোট কেনা", tk(b.purchased), ""],
            ["দেওয়া", tk(b.paid), ""],
            [
              b.due < 0 ? "অগ্রিম দেওয়া" : "বাকি",
              tk(Math.abs(b.due)),
              b.due > 0 ? "text-amber-700" : "",
            ],
          ].map(([k, v, tone]) => (
            <div key={k} className="bg-background rounded-xl border p-3">
              <p className="text-muted-foreground text-xs">{k}</p>
              <p className={cn("font-semibold tabular-nums", tone)}>{v}</p>
            </div>
          ))}
        </div>

        <section className="bg-background grid gap-3 rounded-xl border p-4">
          <h2 className="font-semibold">টাকা দিন</h2>
          <PaymentForm
            supplierId={s.id}
            due={Math.max(0, b.due)}
            purchases={open.map((p) => ({ id: p.id, number: p.number }))}
          />
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="bg-background rounded-xl border p-4">
            <h2 className="mb-2 font-semibold">ক্রয়</h2>
            {s.purchases.length === 0 ? (
              <p className="text-muted-foreground text-sm">এখনো কোনো ক্রয় নেই</p>
            ) : (
              <ul className="divide-y text-sm">
                {s.purchases.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <Link
                      href={`/admin/purchases/${p.id}`}
                      className="flex items-center gap-2 underline-offset-4 hover:underline"
                    >
                      <span className="font-mono">{p.number}</span>
                      <PurchaseBadge status={p.status} />
                    </Link>
                    <span className="text-right">
                      <span className="block font-medium tabular-nums">{tk(Number(p.total))}</span>
                      <span className="text-muted-foreground text-xs">
                        {dateFmt.format(p.createdAt)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="bg-background rounded-xl border p-4">
            <h2 className="mb-2 font-semibold">পরিশোধ</h2>
            {s.payments.length === 0 ? (
              <p className="text-muted-foreground text-sm">এখনো কোনো টাকা দেওয়া হয়নি</p>
            ) : (
              <ul className="divide-y text-sm">
                {s.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      {dateFmt.format(p.paidAt)} · {PAYMENT_METHOD_LABEL[p.method] ?? p.method}
                      {p.purchase ? (
                        <Link
                          href={`/admin/purchases/${p.purchase.id}`}
                          className="text-muted-foreground font-mono"
                        >
                          {" "}
                          · {p.purchase.number}
                        </Link>
                      ) : null}
                      {p.note ? <span className="text-muted-foreground"> — {p.note}</span> : null}
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="font-medium tabular-nums">{tk(Number(p.amount))}</span>
                      <DeletePaymentButton id={p.id} label={`${tk(Number(p.amount))} পরিশোধ`} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <details className="bg-background rounded-xl border p-4">
          <summary className="cursor-pointer font-medium">সাপ্লায়ারের তথ্য বদলান</summary>
          <div className="mt-3">
            <SupplierForm
              supplierId={s.id}
              initial={{
                name: s.name,
                phone: s.phone ?? "",
                address: s.address ?? "",
                note: s.note ?? "",
              }}
            />
          </div>
        </details>
      </div>
    </>
  );
}
