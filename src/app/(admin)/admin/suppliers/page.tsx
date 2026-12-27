import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { supplierBalances } from "@/lib/supplier-balance";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { SupplierForm } from "@/components/admin/purchase-forms";

export const metadata: Metadata = { title: "সাপ্লায়ার" };
const tk = (v: number) => `৳${Math.round(v).toLocaleString("bn-BD")}`;

export default function SuppliersPage() {
  return (
    <>
      <PageHeader
        title="সাপ্লায়ার"
        description="যাদের কাছ থেকে মাল কেনেন — মোট কেনা, দেওয়া আর বাকি টাকা।"
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  await requirePermission("purchases:manage");
  const [suppliers, balances] = await Promise.all([
    prisma.supplier.findMany({ orderBy: [{ isActive: "desc" }, { name: "asc" }] }),
    supplierBalances(),
  ]);
  const totalDue = [...balances.values()].reduce((s, b) => s + Math.max(0, b.due), 0);
  return (
    <div className="grid gap-4">
      <details className="bg-background rounded-xl border p-4">
        <summary className="cursor-pointer font-medium">+ নতুন সাপ্লায়ার</summary>
        <div className="mt-3">
          <SupplierForm />
        </div>
      </details>
      {suppliers.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
          এখনো কোনো সাপ্লায়ার নেই
        </p>
      ) : (
        <div className="bg-background overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-muted-foreground border-b text-left">
              <tr>
                <th className="p-3 font-normal">সাপ্লায়ার</th>
                <th className="p-3 text-right font-normal">মোট কেনা</th>
                <th className="p-3 text-right font-normal">দেওয়া</th>
                <th className="p-3 text-right font-normal">বাকি</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {suppliers.map((s) => {
                const b = balances.get(s.id) ?? { purchased: 0, paid: 0, due: 0 };
                return (
                  <tr key={s.id} className={cn(!s.isActive && "opacity-60")}>
                    <td className="p-3">
                      <Link
                        href={`/admin/suppliers/${s.id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {s.name}
                      </Link>
                      <p className="text-muted-foreground text-xs">
                        {s.phone ?? "নম্বর নেই"}
                        {!s.isActive ? " · বন্ধ" : ""}
                      </p>
                    </td>
                    <td className="p-3 text-right tabular-nums">{tk(b.purchased)}</td>
                    <td className="p-3 text-right tabular-nums">{tk(b.paid)}</td>
                    <td
                      className={cn(
                        "p-3 text-right font-medium tabular-nums",
                        b.due > 0 ? "text-amber-700" : b.due < 0 ? "text-sky-700" : "",
                      )}
                    >
                      {b.due < 0 ? `অগ্রিম ${tk(-b.due)}` : tk(b.due)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t">
              <tr>
                <td className="p-3 font-medium" colSpan={3}>
                  মোট বাকি
                </td>
                <td className="p-3 text-right font-semibold tabular-nums">{tk(totalDue)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
