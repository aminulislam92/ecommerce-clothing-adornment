import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { getSite } from "@/lib/catalog";
import { formatBDT } from "@/lib/format";
import { PURCHASE_STATUS_LABEL } from "@/lib/purchases";
import { PrintButton } from "@/components/admin/print-button";

export const metadata: Metadata = { title: "ক্রয়ের কাগজ", robots: { index: false } };

// সাপ্লায়ারকে দেওয়ার বা ফাইলে রাখার জন্য — A4
export default function PurchasePrintPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="bg-muted/40 min-h-screen py-6 print:bg-white print:py-0">
      <Suspense fallback={null}>
        <Sheet params={params} />
      </Suspense>
    </div>
  );
}

const dateFmt = new Intl.DateTimeFormat("bn-BD", { dateStyle: "long", timeZone: "Asia/Dhaka" });

async function Sheet({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("purchases:manage");
  const { id } = await params;
  const [pur, site] = await Promise.all([
    prisma.purchase.findUnique({
      where: { id },
      include: { supplier: true, items: { orderBy: { title: "asc" } }, payments: true },
    }),
    getSite(),
  ]);
  if (!pur) notFound();
  const paid = pur.payments.reduce((s, p) => s + Number(p.amount), 0);
  const due = Math.max(0, Number(pur.total) - paid);
  return (
    <>
      <div className="mx-auto mb-4 flex max-w-[210mm] items-center justify-between px-4 print:hidden">
        <Link href={`/admin/purchases/${pur.id}`} className="text-muted-foreground text-sm">
          ← ক্রয়ে ফিরুন
        </Link>
        <PrintButton />
      </div>
      <article className="mx-auto max-w-[210mm] bg-white p-10 text-[13px] text-black shadow print:p-0 print:shadow-none">
        <header className="flex items-start justify-between border-b pb-4">
          <div>
            <h1 className="text-xl font-bold">{site.name}</h1>
            {site.address ? <p>{site.address}</p> : null}
            {site.phone ? <p>ফোন: {site.phone}</p> : null}
          </div>
          <div className="text-right">
            <p className="text-lg font-semibold">ক্রয় অর্ডার</p>
            <p className="font-mono">{pur.number}</p>
            <p>{dateFmt.format(pur.orderedAt ?? pur.createdAt)}</p>
            <p>অবস্থা: {PURCHASE_STATUS_LABEL[pur.status]}</p>
          </div>
        </header>
        <section className="mt-4">
          <p className="font-semibold">সাপ্লায়ার</p>
          <p>{pur.supplier?.name ?? "—"}</p>
          {pur.supplier?.phone ? <p>{pur.supplier.phone}</p> : null}
          {pur.supplier?.address ? <p>{pur.supplier.address}</p> : null}
          {pur.expectedAt ? (
            <p className="mt-1">মাল দেওয়ার তারিখ: {dateFmt.format(pur.expectedAt)}</p>
          ) : null}
        </section>
        <table className="mt-5 w-full border-collapse">
          <thead>
            <tr className="border-y text-left">
              <th className="py-1.5">#</th>
              <th className="py-1.5">পণ্য</th>
              <th className="py-1.5">SKU</th>
              <th className="py-1.5 text-right">পরিমাণ</th>
              <th className="py-1.5 text-right">এসেছে</th>
              <th className="py-1.5 text-right">দর</th>
              <th className="py-1.5 text-right">মোট</th>
            </tr>
          </thead>
          <tbody>
            {pur.items.map((i, k) => (
              <tr key={i.id} className="border-b">
                <td className="py-1.5">{k + 1}</td>
                <td className="py-1.5">
                  {i.title}
                  {i.label ? <span className="text-neutral-600"> ({i.label})</span> : null}
                </td>
                <td className="py-1.5 font-mono text-xs">{i.sku}</td>
                <td className="py-1.5 text-right">{i.quantity}</td>
                <td className="py-1.5 text-right">{i.received}</td>
                <td className="py-1.5 text-right">{formatBDT(i.unitCost)}</td>
                <td className="py-1.5 text-right">
                  {/* সম্পূর্ণ ক্রয়ে যতটা এসেছে ততটার দাম — নিচের মোটের সাথে মেলে */}
                  {formatBDT(
                    Number(i.unitCost) * (pur.status === "RECEIVED" ? i.received : i.quantity),
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 ml-auto grid w-64 gap-1">
          <p className="flex justify-between">
            <span>পণ্যের দাম</span>
            <span>{formatBDT(pur.subtotal)}</span>
          </p>
          {Number(pur.extraCost) ? (
            <p className="flex justify-between">
              <span>ভাড়া / অন্য খরচ</span>
              <span>{formatBDT(pur.extraCost)}</span>
            </p>
          ) : null}
          {Number(pur.discount) ? (
            <p className="flex justify-between">
              <span>ছাড়</span>
              <span>−{formatBDT(pur.discount)}</span>
            </p>
          ) : null}
          <p className="flex justify-between border-t pt-1 font-semibold">
            <span>মোট</span>
            <span>{formatBDT(pur.total)}</span>
          </p>
          <p className="flex justify-between">
            <span>দেওয়া</span>
            <span>{formatBDT(paid)}</span>
          </p>
          <p className="flex justify-between font-semibold">
            <span>বাকি</span>
            <span>{formatBDT(due)}</span>
          </p>
        </div>
        {pur.note ? <p className="mt-6 whitespace-pre-line">নোট: {pur.note}</p> : null}
        <footer className="mt-16 grid grid-cols-2 gap-10 text-center">
          <p className="border-t pt-1">দোকানের পক্ষে</p>
          <p className="border-t pt-1">সাপ্লায়ারের পক্ষে</p>
        </footer>
      </article>
    </>
  );
}
