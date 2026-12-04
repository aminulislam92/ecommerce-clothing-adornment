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
  const coupons = await prisma.coupon.findMany({
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
  });
  const now = new Date();

  return (
    <>
      <PageHeader
        title="কুপন"
        description="ঈদ, প্রথম অর্ডার বা ফেসবুক লাইভের জন্য ছাড়ের কোড।"
        actions={<CouponDialog />}
      />
      {coupons.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
          এখনো কোনো কুপন নেই।
        </p>
      ) : (
        <ul className="grid gap-2">
          {coupons.map((c) => {
            const expired = !!c.expiresAt && c.expiresAt < now;
            const usedUp = c.maxUses !== null && c.usedCount >= c.maxUses;
            const value =
              c.type === "PERCENT" ? `${Number(c.value)}% ছাড়` : `${formatBDT(c.value)} ছাড়`;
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
                </div>
                <div className="flex items-center gap-1">
                  <CouponSwitch id={c.id} code={c.code} isActive={c.isActive} />
                  <CouponDialog
                    coupon={{
                      id: c.id,
                      code: c.code,
                      type: c.type,
                      value: Number(c.value),
                      minOrder: Number(c.minOrder),
                      maxUses: c.maxUses,
                      expiresAt: c.expiresAt ? isoDay(c.expiresAt) : null,
                      isActive: c.isActive,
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
