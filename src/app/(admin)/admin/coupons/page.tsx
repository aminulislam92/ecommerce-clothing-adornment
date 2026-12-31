import type { Metadata } from "next";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { CouponDialog } from "@/components/admin/coupon-dialog";
import { CouponSwitch } from "@/components/admin/coupon-switch";
import { deleteCoupon } from "@/actions/admin/coupons";

export const metadata: Metadata = { title: "কুপন" };

export default function CouponsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Coupons />
    </Suspense>
  );
}

const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});
// <input type="date">-এর জন্য বাংলাদেশ সময়ে YYYY-MM-DD
const isoDay = (d: Date) => new Date(d.getTime() + 6 * 3600 * 1000).toISOString().slice(0, 10);

async function Coupons() {
  await requirePermission("coupons:manage");
  const [coupons, stats, categories, products] = await Promise.all([
    prisma.coupon.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "desc" }] }),
    // প্রতিটা কুপনের হিসাব — বাতিল অর্ডার বাদ
    prisma.order.groupBy({
      by: ["couponId"],
      where: { couponId: { not: null }, status: { not: "CANCELLED" } },
      _count: { _all: true },
      _sum: { discount: true, total: true },
    }),
    prisma.category.findMany({
      select: { id: true, name: true, nameBn: true, parentId: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.product.findMany({
      where: { isActive: true },
      select: { id: true, name: true, nameBn: true },
      orderBy: { name: "asc" },
      take: 1000,
    }),
  ]);
  const byCoupon = new Map(stats.map((x) => [x.couponId, x]));
  const now = new Date();
  // ক্যাটাগরির নাম পুরো পথসহ — "নারী › শাড়ি"
  const catName = new Map(categories.map((c) => [c.id, c.nameBn || c.name]));
  const catParent = new Map(categories.map((c) => [c.id, c.parentId]));
  const catLabel = (id: string) => {
    const parts: string[] = [];
    let cur: string | null | undefined = id;
    for (let i = 0; cur && i < 6; i++) {
      parts.unshift(catName.get(cur) ?? "");
      cur = catParent.get(cur);
    }
    return parts.join(" › ");
  };
  const catOptions = categories
    .map((c) => ({ id: c.id, label: catLabel(c.id) }))
    .sort((a, b) => a.label.localeCompare(b.label, "bn"));
  const prodOptions = products.map((p) => ({ id: p.id, label: p.nameBn || p.name }));

  return (
    <>
      <PageHeader
        title="কুপন"
        description="ঈদ, প্রথম অর্ডার বা ফেসবুক লাইভের জন্য ছাড়ের কোড।"
        actions={<CouponDialog categories={catOptions} products={prodOptions} />}
      />
      {coupons.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
          এখনো কোনো কুপন নেই।
        </p>
      ) : (
        <ul className="grid gap-2">
          {coupons.map((c) => {
            const expired = !!c.expiresAt && c.expiresAt < now;
            const notYet = !!c.startsAt && c.startsAt > now;
            const st = byCoupon.get(c.id);
            const usedUp = c.maxUses !== null && c.usedCount >= c.maxUses;
            const value =
              c.type === "FREE_DELIVERY"
                ? "ফ্রি ডেলিভারি"
                : c.type === "PERCENT"
                  ? `${Number(c.value)}% ছাড়${c.maxDiscount ? ` (সর্বোচ্চ ${formatBDT(c.maxDiscount)})` : ""}`
                  : `${formatBDT(c.value)} ছাড়`;
            const rules = [
              c.isPublic ? "দোকানে দেখায়" : "গোপন",
              c.firstOrderOnly ? "শুধু প্রথম অর্ডারে" : null,
              c.perCustomer ? `একজন ${c.perCustomer}বার` : null,
              c.scope === "INCLUDE"
                ? `শুধু ${c.categoryIds.length + c.productIds.length}টি ক্যাটাগরি/পণ্যে`
                : c.scope === "EXCLUDE"
                  ? `${c.categoryIds.length + c.productIds.length}টি ক্যাটাগরি/পণ্য বাদে`
                  : null,
              c.allowSaleItems ? null : "সেলের পণ্যে নয়",
            ].filter(Boolean);
            return (
              <li
                key={c.id}
                className={cn(
                  "bg-background flex flex-wrap items-center gap-3 rounded-xl border p-3",
                  !c.isActive && "opacity-60",
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold">{c.code}</span>
                    <span className="text-sm">{value}</span>
                    {expired ? (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs text-rose-900">
                        মেয়াদ শেষ
                      </span>
                    ) : null}
                    {notYet ? (
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-900">
                        {dateFmt.format(c.startsAt!)} থেকে
                      </span>
                    ) : null}
                    {usedUp ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                        সব ব্যবহার হয়ে গেছে
                      </span>
                    ) : null}
                  </p>
                  <p className="text-muted-foreground mt-0.5 text-xs">
                    {Number(c.minOrder) > 0 ? `${formatBDT(c.minOrder)}+ কেনাকাটায় · ` : ""}
                    ব্যবহার {c.usedCount}
                    {c.maxUses !== null ? `/${c.maxUses}` : ""}বার
                    {c.expiresAt ? ` · ${dateFmt.format(c.expiresAt)} পর্যন্ত` : ""}
                  </p>
                  <p className="text-muted-foreground mt-0.5 text-xs">{rules.join(" · ")}</p>
                  <p className="mt-1 text-xs" data-testid={`coupon-stats-${c.code}`}>
                    অর্ডার {(st?._count._all ?? 0).toLocaleString("bn-BD")}টি · ছাড় দেওয়া{" "}
                    {formatBDT(st?._sum.discount ?? 0)} · বিক্রি {formatBDT(st?._sum.total ?? 0)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <CouponSwitch id={c.id} code={c.code} isActive={c.isActive} />
                  <CouponDialog
                    categories={catOptions}
                    products={prodOptions}
                    coupon={{
                      id: c.id,
                      code: c.code,
                      type: c.type,
                      value: Number(c.value),
                      minOrder: Number(c.minOrder),
                      maxUses: c.maxUses,
                      startsAt: c.startsAt ? isoDay(c.startsAt) : null,
                      expiresAt: c.expiresAt ? isoDay(c.expiresAt) : null,
                      isActive: c.isActive,
                      maxDiscount: c.maxDiscount === null ? null : Number(c.maxDiscount),
                      perCustomer: c.perCustomer,
                      firstOrderOnly: c.firstOrderOnly,
                      scope: c.scope as "ALL" | "INCLUDE" | "EXCLUDE",
                      categoryIds: c.categoryIds,
                      productIds: c.productIds,
                      allowSaleItems: c.allowSaleItems,
                      isPublic: c.isPublic,
                      note: c.note,
                    }}
                  />
                  <ConfirmDelete
                    title={`"${c.code}" মুছবেন?`}
                    description="অর্ডারে ব্যবহার হয়ে থাকলে মোছা হবে না, শুধু বন্ধ হবে।"
                    action={deleteCoupon.bind(null, c.id)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
