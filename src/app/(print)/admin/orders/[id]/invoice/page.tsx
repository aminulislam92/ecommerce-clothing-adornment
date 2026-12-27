import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { getSite } from "@/lib/catalog";
import { formatBDT } from "@/lib/format";
import { PrintButton } from "@/components/admin/print-button";

export const metadata: Metadata = { title: "ইনভয়েস", robots: { index: false } };

// অ্যাডমিনের সাইডবার ছাড়া আলাদা পেজ — A4 কাগজে সরাসরি প্রিন্ট
export default function InvoicePage({ params }: PageProps<"/admin/orders/[id]/invoice">) {
  return (
    <div className="bg-muted/40 min-h-screen py-6 print:bg-white print:py-0">
      <Suspense fallback={null}>
        <Invoice params={params} />
      </Suspense>
    </div>
  );
}

const dateFmt = new Intl.DateTimeFormat("bn-BD", { dateStyle: "long", timeZone: "Asia/Dhaka" });

async function Invoice({ params }: { params: PageProps<"/admin/orders/[id]/invoice">["params"] }) {
  await requirePermission("orders:view");
  const { id } = await params;
  const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) notFound();
  const site = await getSite();
  const addr = order.shippingAddress as { district?: string; area?: string; address?: string };
  const advance = Number(order.advancePaid);
  const due = Math.max(0, Number(order.total) - advance);
  const collect = order.paymentStatus === "PAID" ? 0 : due;

  return (
    <>
      <div className="mx-auto mb-4 flex max-w-[210mm] items-center justify-between px-4 print:hidden">
        <Link href={`/admin/orders/${order.id}`} className="text-muted-foreground text-sm">
          ← অর্ডারে ফিরুন
        </Link>
        <PrintButton />
      </div>

      <article className="mx-auto max-w-[210mm] bg-white p-8 text-sm text-black shadow-sm print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b-2 border-black pb-4">
          <div>
            <p className="font-display text-2xl font-bold">{site.name}</p>
            {site.address ? <p className="mt-1">{site.address}</p> : null}
            {site.phone ? <p>ফোন: {site.phone}</p> : null}
          </div>
          <div className="text-right">
            <p className="text-xl font-bold">ইনভয়েস</p>
            <p className="mt-1 font-semibold">{order.orderNumber}</p>
            <p>{dateFmt.format(order.createdAt)}</p>
          </div>
        </header>

        <section className="mt-4 grid grid-cols-2 gap-6">
          <div>
            <p className="text-xs font-semibold text-neutral-500">ডেলিভারি ঠিকানা</p>
            <p className="mt-1 text-base font-semibold">{order.customerName}</p>
            <p>{order.customerPhone}</p>
            <p>{[addr.address, addr.area, addr.district].filter(Boolean).join(", ")}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold text-neutral-500">কুরিয়ারে আদায় করবেন</p>
            <p className="mt-1 text-3xl font-bold">{formatBDT(collect)}</p>
            <p className="text-xs">{collect === 0 ? "পরিশোধিত" : "ক্যাশ অন ডেলিভারি"}</p>
          </div>
        </section>

        <table className="mt-6 w-full border-collapse">
          <thead>
            <tr className="border-y border-black text-left">
              <th className="py-2 font-semibold">#</th>
              <th className="py-2 font-semibold">পণ্য</th>
              <th className="py-2 text-right font-semibold">দাম</th>
              <th className="py-2 text-right font-semibold">পরিমাণ</th>
              <th className="py-2 text-right font-semibold">মোট</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((i, n) => (
              <tr key={i.id} className="border-b border-neutral-300">
                <td className="py-2 align-top">{n + 1}</td>
                <td className="py-2">
                  {i.productName}
                  {i.variantInfo ? (
                    <span className="block text-xs text-neutral-600">{i.variantInfo}</span>
                  ) : null}
                </td>
                <td className="py-2 text-right align-top">{formatBDT(i.unitPrice)}</td>
                <td className="py-2 text-right align-top">{i.quantity}</td>
                <td className="py-2 text-right align-top">
                  {formatBDT(Number(i.unitPrice) * i.quantity)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="mt-4 ml-auto grid w-64 gap-1">
          <div className="flex justify-between">
            <dt>সাবটোটাল</dt>
            <dd>{formatBDT(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>ডেলিভারি চার্জ</dt>
            <dd>{formatBDT(order.deliveryCharge)}</dd>
          </div>
          {Number(order.discount) > 0 ? (
            <div className="flex justify-between">
              <dt>ছাড়</dt>
              <dd>−{formatBDT(order.discount)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-black pt-1 font-bold">
            <dt>মোট</dt>
            <dd>{formatBDT(order.total)}</dd>
          </div>
          {advance > 0 ? (
            <div className="flex justify-between">
              <dt>অগ্রিম পরিশোধ</dt>
              <dd>−{formatBDT(advance)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between text-base font-bold">
            <dt>বাকি</dt>
            <dd>{formatBDT(collect)}</dd>
          </div>
        </dl>

        {order.note ? (
          <p className="mt-6 rounded border border-neutral-300 p-2">
            <span className="font-semibold">নির্দেশনা:</span> {order.note}
          </p>
        ) : null}

        <footer className="mt-10 border-t border-neutral-300 pt-3 text-center text-xs text-neutral-600">
          {site.name}-এর সাথে কেনাকাটার জন্য ধন্যবাদ। পণ্য হাতে পেয়ে দেখে নিন।
        </footer>
      </article>
    </>
  );
}
