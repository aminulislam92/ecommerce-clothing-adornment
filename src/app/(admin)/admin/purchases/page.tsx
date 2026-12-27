import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { getPage, getParam, paginate } from "@/lib/admin-query";
import { purchasePaid, supplierBalances } from "@/lib/supplier-balance";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { Pager } from "@/components/admin/pager";
import { PurchaseBadge } from "@/components/admin/purchase-badge";

export const metadata: Metadata = { title: "ক্রয়" };

type SP = Record<string, string | string[] | undefined>;
const TABS = [
  { key: "", label: "চলমান" },
  { key: "DRAFT", label: "খসড়া" },
  { key: "RECEIVED", label: "সব এসেছে" },
  { key: "CANCELLED", label: "বাতিল" },
  { key: "all", label: "সব" },
] as const;
const PAGE = 30;
const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});
const tk = (v: number) => `৳${Math.round(v).toLocaleString("bn-BD")}`;

export default function PurchasesPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <>
      <PageHeader
        title="ক্রয়"
        description="সাপ্লায়ারের কাছ থেকে মাল কেনা — অর্ডার দিন, মাল এলে বুঝে নিন, টাকা দিন।"
        actions={
          <Button nativeButton={false} render={<Link href="/admin/purchases/new" />}>
            <Plus /> নতুন ক্রয়
          </Button>
        }
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <List searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function List({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("purchases:manage");
  const sp = await searchParams;
  const tab = getParam(sp, "s");
  const page = getPage(sp);
  const where: Prisma.PurchaseWhereInput =
    tab === "all"
      ? {}
      : tab
        ? { status: tab as Prisma.EnumPurchaseStatusFilter["equals"] }
        : { status: { in: ["ORDERED", "PARTIAL"] } };
  const [total, rows, balances] = await Promise.all([
    prisma.purchase.count({ where }),
    prisma.purchase.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...paginate(page, PAGE),
      include: {
        supplier: { select: { name: true } },
        items: { select: { quantity: true, received: true } },
      },
    }),
    supplierBalances(),
  ]);
  const paid = await purchasePaid(rows.map((r) => r.id));
  const due = [...balances.values()].reduce((s, b) => s + Math.max(0, b.due), 0);
  return (
    <div className="grid gap-4">
      <div className="bg-background flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
        <p className="text-sm">
          সাপ্লায়ারদের মোট বাকি:{" "}
          <span className={cn("font-semibold tabular-nums", due > 0 && "text-amber-700")}>
            {tk(due)}
          </span>
        </p>
        <Link
          href="/admin/suppliers"
          className="text-primary text-sm underline-offset-4 hover:underline"
        >
          সাপ্লায়ার অনুযায়ী দেখুন
        </Link>
      </div>
      <nav aria-label="অবস্থা" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key ? `/admin/purchases?s=${t.key}` : "/admin/purchases"}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              tab === t.key
                ? "bg-primary text-primary-foreground border-transparent"
                : "bg-background",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
          {tab ? "এখানে কিছু নেই" : 'এখন কোনো ক্রয় চলমান নেই — উপরে "নতুন ক্রয়" চাপুন'}
        </p>
      ) : (
        <ul className="grid gap-2">
          {rows.map((r) => {
            const qty = r.items.reduce((s, i) => s + i.quantity, 0);
            const got = r.items.reduce((s, i) => s + i.received, 0);
            const p = paid.get(r.id) ?? 0;
            return (
              <li key={r.id}>
                <Link
                  href={`/admin/purchases/${r.id}`}
                  className="bg-background hover:border-foreground/30 grid gap-1 rounded-xl border p-3 sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      <span className="font-mono">{r.number}</span>
                      <PurchaseBadge status={r.status} />
                    </p>
                    <p className="text-muted-foreground text-sm">
                      {r.supplier?.name ?? "সাপ্লায়ার নেই"} · {dateFmt.format(r.createdAt)} ·{" "}
                      {got.toLocaleString("bn-BD")}/{qty.toLocaleString("bn-BD")} পিস এসেছে
                      {r.expectedAt && ["ORDERED", "PARTIAL"].includes(r.status)
                        ? ` · আসার কথা ${dateFmt.format(r.expectedAt)}`
                        : ""}
                    </p>
                  </div>
                  <div className="text-sm sm:text-right">
                    <p className="font-semibold tabular-nums">{tk(Number(r.total))}</p>
                    {p > 0 ? <p className="text-muted-foreground text-xs">দেওয়া {tk(p)}</p> : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={page} total={total} pageSize={PAGE} searchParams={tab ? { s: tab } : {}} />
    </div>
  );
}
