import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { getPage, getParam, paginate } from "@/lib/admin-query";
import { DEFAULT_LOW_STOCK } from "@/lib/stock";
import { unitPrice } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { Pager } from "@/components/admin/pager";
import { StockSheet } from "@/components/admin/stock-sheet";

export const metadata: Metadata = { title: "কেনা দাম ও স্টক" };

const PAGE = 50;
const FILTERS = [
  { key: "", label: "সব" },
  { key: "nocost", label: "কেনা দাম নেই" },
  { key: "low", label: "কম স্টক" },
  { key: "out", label: "স্টক শেষ" },
] as const;

type SP = Record<string, string | string[] | undefined>;

export default function StockSheetPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <>
      <PageHeader
        title="কেনা দাম ও স্টক"
        description="সব পণ্যের কেনা দাম আর গুনে পাওয়া স্টক একসাথে বসান। লাভ-ক্ষতির হিসাব কেনা দাম থেকে হয়।"
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Sheet searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Sheet({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("products:edit");
  const sp = await searchParams;
  const q = getParam(sp, "q").slice(0, 60);
  const f = getParam(sp, "f");
  const page = getPage(sp);

  let lowIds: string[] | null = null;
  if (f === "low") {
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "ProductVariant"
      WHERE "isActive" AND "stock" <= COALESCE("lowStockAt", ${DEFAULT_LOW_STOCK})`;
    lowIds = rows.map((r) => r.id);
  }
  const where: Prisma.ProductVariantWhereInput = {
    ...(q
      ? {
          OR: [
            { sku: { contains: q.toUpperCase() } },
            { label: { contains: q, mode: "insensitive" } },
            { product: { name: { contains: q, mode: "insensitive" } } },
            { product: { nameBn: { contains: q } } },
          ],
        }
      : {}),
    ...(f === "nocost" ? { costPrice: null } : {}),
    ...(f === "out" ? { stock: 0, isActive: true } : {}),
    ...(lowIds ? { id: { in: lowIds } } : {}),
  };
  const [total, rows, missing, value] = await Promise.all([
    prisma.productVariant.count({ where }),
    prisma.productVariant.findMany({
      where,
      orderBy: [{ product: { name: "asc" } }, { position: "asc" }, { sku: "asc" }],
      ...paginate(page, PAGE),
      select: {
        id: true,
        sku: true,
        label: true,
        stock: true,
        costPrice: true,
        price: true,
        salePrice: true,
        isActive: true,
        product: {
          select: {
            id: true,
            name: true,
            nameBn: true,
            basePrice: true,
            salePrice: true,
            images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
          },
        },
      },
    }),
    prisma.productVariant.count({ where: { costPrice: null, isActive: true } }),
    prisma.$queryRaw<{ cost: unknown; units: bigint }[]>`
      SELECT COALESCE(SUM("stock" * "costPrice"), 0) AS cost, COALESCE(SUM("stock"), 0) AS units
      FROM "ProductVariant" WHERE "isActive" AND "stock" > 0`,
  ]);
  const num = (v: number) => v.toLocaleString("bn-BD");
  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (f) p.set("f", f);
    for (const [k, v] of Object.entries(patch)) v ? p.set(k, v) : p.delete(k);
    const s = p.toString();
    return `/admin/products/stock${s ? `?${s}` : ""}`;
  };

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="bg-background rounded-xl border p-3">
          <p className="text-muted-foreground text-xs">স্টকের মোট কেনা মূল্য</p>
          <p className="font-semibold tabular-nums">
            ৳{num(Math.round(Number(value[0]?.cost ?? 0)))}
          </p>
        </div>
        <div className="bg-background rounded-xl border p-3">
          <p className="text-muted-foreground text-xs">মোট পিস</p>
          <p className="font-semibold tabular-nums">{num(Number(value[0]?.units ?? 0))}</p>
        </div>
        <div className="bg-background rounded-xl border p-3">
          <p className="text-muted-foreground text-xs">কেনা দাম বাকি</p>
          <p className={cn("font-semibold tabular-nums", missing > 0 && "text-amber-700")}>
            {missing ? `${num(missing)}টি ভ্যারিয়েন্ট` : "সব বসানো"}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="ছাঁকুনি" className="flex flex-wrap gap-2">
          {FILTERS.map((x) => (
            <Link
              key={x.key}
              href={qs({ f: x.key, page: "" })}
              aria-current={f === x.key ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 text-sm",
                f === x.key
                  ? "bg-primary text-primary-foreground border-transparent"
                  : "bg-background",
              )}
            >
              {x.label}
            </Link>
          ))}
        </nav>
        <form action="/admin/products/stock" className="ml-auto flex gap-2">
          {f ? <input type="hidden" name="f" value={f} /> : null}
          <input
            name="q"
            defaultValue={q}
            placeholder="নাম বা SKU"
            aria-label="খুঁজুন"
            className="bg-background h-9 w-48 rounded-lg border px-3 text-sm"
          />
          <button type="submit" className="h-9 rounded-lg border px-3 text-sm">
            খুঁজুন
          </button>
        </form>
      </div>
      <StockSheet
        rows={rows.map((v) => {
          const price = unitPrice(v, v.product);
          return {
            variantId: v.id,
            productId: v.product.id,
            title: v.product.nameBn || v.product.name,
            label: v.label,
            sku: v.sku,
            image: v.product.images[0]?.url ?? null,
            price,
            cost: v.costPrice?.toString() ?? "",
            stock: v.stock,
            isActive: v.isActive,
          };
        })}
      />
      <Pager
        page={page}
        total={total}
        pageSize={PAGE}
        searchParams={Object.fromEntries(Object.entries({ q, f }).filter(([, v]) => v))}
      />
    </div>
  );
}
