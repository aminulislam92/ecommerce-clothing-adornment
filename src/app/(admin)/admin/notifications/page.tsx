import type { Metadata } from "next";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { getCustomerNotifySettings } from "@/lib/customer-notify";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { BroadcastForm, CustomerNotifySettingsForm } from "@/components/admin/broadcast-form";

export const metadata: Metadata = { title: "কাস্টমারকে নোটিফিকেশন" };

const AUDIENCE_LABEL: Record<string, string> = {
  ALL: "সব কাস্টমার",
  BUYERS: "যারা কিনেছেন",
  WISHLIST: "পণ্য পছন্দে রেখেছেন",
};
const timeFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});

export default function CustomerNotificationsPage() {
  return (
    <>
      <PageHeader
        title="কাস্টমারকে নোটিফিকেশন"
        description="অফার বা খবর কাস্টমারের বেলে (আর চালু থাকলে ফোনে) পাঠান। অর্ডারের খবর নিজে থেকেই যায়।"
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Body />
      </Suspense>
    </>
  );
}

async function Body() {
  const user = await requirePermission("notifications:send");
  const [products, history, settings, pushDevices] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true, wishlist: { some: {} } },
      select: { id: true, name: true, nameBn: true, _count: { select: { wishlist: true } } },
      orderBy: { wishlist: { _count: "desc" } },
      take: 300,
    }),
    prisma.notificationBroadcast.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        _count: { select: { notifications: { where: { readAt: { not: null } } } } },
      },
    }),
    getCustomerNotifySettings(),
    prisma.pushSubscription.count(),
  ]);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
      <div className="grid gap-6">
        <BroadcastForm
          products={products.map((p) => ({
            id: p.id,
            name: p.nameBn || p.name,
            count: p._count.wishlist,
          }))}
        />
        <section aria-labelledby="bc-history" className="bg-background rounded-xl border">
          <h2 id="bc-history" className="border-b px-4 py-3 font-semibold">
            আগে পাঠানো
          </h2>
          {history.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-muted-foreground border-b text-left">
                  <tr>
                    <th className="px-4 py-2 font-medium">কবে</th>
                    <th className="px-4 py-2 font-medium">শিরোনাম</th>
                    <th className="px-4 py-2 font-medium">কাদের</th>
                    <th className="px-4 py-2 text-right font-medium">পেয়েছেন</th>
                    <th className="px-4 py-2 text-right font-medium">খুলেছেন</th>
                    <th className="px-4 py-2 text-right font-medium">SMS</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {history.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-2 whitespace-nowrap">{timeFmt.format(b.createdAt)}</td>
                      <td className="px-4 py-2">{b.title}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{AUDIENCE_LABEL[b.audience]}</td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {b.sentCount.toLocaleString("bn-BD")}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {b._count.notifications.toLocaleString("bn-BD")}
                        {b.sentCount ? (
                          <span className="text-muted-foreground">
                            {" "}
                            (
                            {Math.round(
                              (b._count.notifications / b.sentCount) * 100,
                            ).toLocaleString("bn-BD")}
                            %)
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {b.smsCount.toLocaleString("bn-BD")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted-foreground px-4 py-8 text-center text-sm">
              এখনো কিছু পাঠানো হয়নি।
            </p>
          )}
        </section>
      </div>
      <div className="grid gap-6">
        <CustomerNotifySettingsForm
          initial={settings}
          canEdit={can(user.role, "settings:manage")}
        />
        <section className="bg-background rounded-xl border p-4 text-sm">
          <h2 className="font-semibold">ফোনে পুশ</h2>
          <p className="text-muted-foreground mt-1">
            {pushDevices.toLocaleString("bn-BD")}টি ডিভাইসে চালু। কাস্টমার নিজে অ্যাকাউন্ট → নোটিফিকেশন
            পাতা থেকে চালু করেন; তাহলে সাইট বন্ধ থাকলেও ফোনে আসে।
          </p>
        </section>
      </div>
    </div>
  );
}
