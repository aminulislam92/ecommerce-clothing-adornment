import type { Metadata } from "next";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { getAnnouncementSettings, getAutoOffers, settleFlashSales } from "@/lib/offers";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import {
  AnnouncementForm,
  AutoOffersForm,
  CancelFlashSale,
  FlashSaleForm,
} from "@/components/admin/offers-forms";

export const metadata: Metadata = { title: "অফার ও ফ্ল্যাশ সেল" };

export default function OffersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Offers />
    </Suspense>
  );
}

const dt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});

const STATUS: Record<string, { label: string; cls: string }> = {
  SCHEDULED: { label: "অপেক্ষায়", cls: "bg-amber-100 text-amber-900" },
  STARTING: { label: "চালু হচ্ছে", cls: "bg-amber-100 text-amber-900" },
  ACTIVE: { label: "চলছে", cls: "bg-emerald-100 text-emerald-900" },
  ENDING: { label: "শেষ হচ্ছে", cls: "bg-muted" },
  ENDED: { label: "শেষ", cls: "bg-muted" },
  CANCELLED: { label: "বাতিল", cls: "bg-muted" },
};

async function Offers() {
  await requirePermission("coupons:manage");
  await settleFlashSales();
  const [ann, auto, sales, products] = await Promise.all([
    getAnnouncementSettings(),
    getAutoOffers(),
    prisma.flashSale.findMany({ orderBy: { startsAt: "desc" }, take: 30 }),
    prisma.product.findMany({
      where: { isActive: true },
      select: { id: true, name: true, nameBn: true },
      orderBy: { name: "asc" },
      take: 1000,
    }),
  ]);
  const prodOptions = products.map((p) => ({ id: p.id, label: p.nameBn || p.name }));

  return (
    <>
      <PageHeader
        title="অফার ও ফ্ল্যাশ সেল"
        description="উপরের চলমান অফার, নির্দিষ্ট টাকার বেশি কিনলে ছাড়, আর সময় বাঁধা ফ্ল্যাশ সেল।"
      />
      <div className="grid gap-6">
        <AnnouncementForm initial={ann} />
        <AutoOffersForm initial={auto} />

        <section aria-labelledby="fs-h" className="grid gap-4 rounded-xl border p-4">
          <div>
            <h2 id="fs-h" className="font-semibold">
              ফ্ল্যাশ সেল
            </h2>
            <p className="text-muted-foreground text-sm">
              সময় হলে নিজে চালু হয়, শেষ হলে আগের দাম ফেরে। পণ্যের পাতায় আর হোমে কাউন্টডাউন দেখায়।
            </p>
          </div>
          <FlashSaleForm products={prodOptions} />
          {sales.length ? (
            <ul className="divide-y rounded-lg border" aria-label="ফ্ল্যাশ সেলগুলো">
              {sales.map((s) => {
                const st = STATUS[s.status] ?? STATUS.ENDED;
                const live = ["SCHEDULED", "ACTIVE"].includes(s.status);
                return (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center gap-3 p-3 text-sm"
                    data-testid={`flash-${s.name}`}
                  >
                    <span className="font-medium">{s.name}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs ${st.cls}`}>{st.label}</span>
                    <span className="text-muted-foreground">
                      {s.type === "PERCENT"
                        ? `${Number(s.value).toLocaleString("bn-BD")}% ছাড়`
                        : `৳${Number(s.value).toLocaleString("bn-BD")} ছাড়`}{" "}
                      · {s.productIds.length.toLocaleString("bn-BD")}টি পণ্য
                    </span>
                    <span className="text-muted-foreground">
                      {dt.format(s.startsAt)} – {dt.format(s.endsAt)}
                    </span>
                    {live ? (
                      <span className="ml-auto">
                        <CancelFlashSale id={s.id} name={s.name} />
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>
      </div>
    </>
  );
}
