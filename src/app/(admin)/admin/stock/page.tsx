import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { getPage, getParam, paginate } from "@/lib/admin-query";
import { STOCK_REASON_LABEL } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { Pager } from "@/components/admin/pager";
import { StockAdjust } from "@/components/admin/stock-adjust";

export const metadata: Metadata = { title: "স্টক" };
type SP = Record<string, string | string[] | undefined>;
const PAGE = 50;
const timeFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});
const n = (v: number) => v.toLocaleString("bn-BD");
const FILTERS = [
  { key: "", label: "সব" },
  { key: "SALE", label: "বিক্রি" },
  { key: "PURCHASE", label: "ক্রয়" },
  { key: "RETURN,CANCEL", label: "ফেরত/বাতিল" },
  { key: "DAMAGE,LOSS,ADJUST,COUNT", label: "সমন্বয় ও গণনা" },
] as const;

export default function StockPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <>
      <PageHeader
        title="স্টক"
        description="নষ্ট, হারানো বা অন্য কারণে স্টক কমান-বাড়ান, আর পুরো দোকানের স্টকের খাতা দেখুন।"
      />
      <div className="grid gap-6">
        <section className="bg-background rounded-xl border p-4">
          <h2 className="mb-3 font-semibold">স্টক সমন্বয়</h2>
          <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <Gate />
          </Suspense>
        </section>
        <Suspense fallback={<Skeleton className="h-96 w-full" />}>
          <Ledger searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Gate() {
  await requirePermission("inventory:manage");
  return <StockAdjust />;
}

async function Ledger({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("inventory:manage");
  const sp = await searchParams;
  const r = getParam(sp, "r");
  const q = getParam(sp, "q").slice(0, 60);
  const page = getPage(sp);
  const reasons = r ? r.split(",").filter((x) => x in STOCK_REASON_LABEL) : [];
  const where: Prisma.StockMovementWhereInput = {
    ...(reasons.length ? { reason: { in: reasons as Prisma.EnumStockReasonFilter["in"] } } : {}),
    ...(q
      ? {
          OR: [
            { sku: { contains: q.toUpperCase() } },
            { label: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.stockMovement.count({ where }),
    prisma.stockMovement.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...paginate(page, PAGE),
      include: {
        variant: { select: { product: { select: { id: true, name: true, nameBn: true } } } },
      },
    }),
  ]);
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(rows.map((x) => x.userId).filter(Boolean))] as string[] } },
    select: { id: true, name: true },
  });
  const who = new Map(users.map((u) => [u.id, u.name]));

  return (
    <section className="bg-background grid gap-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">স্টকের খাতা</h2>
        <form action="/admin/stock" className="flex gap-2">
          {r ? <input type="hidden" name="r" value={r} /> : null}
          <input
            name="q"
            defaultValue={q}
            placeholder="SKU বা ভ্যারিয়েন্ট"
            aria-label="খাতায় খুঁজুন"
            className="bg-background h-9 w-44 rounded-lg border px-3 text-sm"
          />
          <button type="submit" className="h-9 rounded-lg border px-3 text-sm">
            খুঁজুন
          </button>
        </form>
      </div>
      <nav aria-label="কারণ" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={`/admin/stock${f.key || q ? `?${new URLSearchParams({ ...(f.key ? { r: f.key } : {}), ...(q ? { q } : {}) })}` : ""}`}
            aria-current={r === f.key ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              r === f.key
                ? "bg-primary text-primary-foreground border-transparent"
                : "bg-background",
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="text-muted-foreground py-6 text-center text-sm">কিছু নেই</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-muted-foreground text-left">
              <tr>
                <th className="py-1.5 pr-3 font-normal">সময়</th>
                <th className="py-1.5 pr-3 font-normal">পণ্য</th>
                <th className="py-1.5 pr-3 font-normal">কারণ</th>
                <th className="py-1.5 pr-3 text-right font-normal">বদল</th>
                <th className="py-1.5 pr-3 text-right font-normal">পরে</th>
                <th className="py-1.5 font-normal">কে</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((m) => (
                <tr key={m.id}>
                  <td className="py-1.5 pr-3 whitespace-nowrap">{timeFmt.format(m.createdAt)}</td>
                  <td className="py-1.5 pr-3">
                    {m.variant?.product ? (
                      <Link
                        href={`/admin/products/${m.variant.product.id}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {m.variant.product.nameBn || m.variant.product.name}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">মুছে ফেলা পণ্য</span>
                    )}
                    <span className="text-muted-foreground block text-xs">
                      {m.label ? `${m.label} · ` : ""}
                      <span className="font-mono">{m.sku}</span>
                    </span>
                  </td>
                  <td className="py-1.5 pr-3">
                    {STOCK_REASON_LABEL[m.reason] ?? m.reason}
                    {m.note ? <span className="text-muted-foreground"> — {m.note}</span> : null}
                  </td>
                  <td
                    className={cn(
                      "py-1.5 pr-3 text-right font-medium tabular-nums",
                      m.change > 0 ? "text-emerald-700" : "text-rose-700",
                    )}
                  >
                    {m.change > 0 ? "+" : "−"}
                    {n(Math.abs(m.change))}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{n(m.after)}</td>
                  <td className="py-1.5">
                    {m.orderId ? (
                      <Link
                        href={`/admin/orders/${m.orderId}`}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        অর্ডার
                      </Link>
                    ) : m.reason === "PURCHASE" && m.refId ? (
                      <Link
                        href={`/admin/purchases/${m.refId}`}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {m.note ?? "ক্রয়"}
                      </Link>
                    ) : m.userId ? (
                      (who.get(m.userId) ?? "স্টাফ")
                    ) : (
                      <span className="text-muted-foreground">দোকান</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager
        page={page}
        total={total}
        pageSize={PAGE}
        searchParams={Object.fromEntries(Object.entries({ r, q }).filter(([, v]) => v))}
      />
    </section>
  );
}
