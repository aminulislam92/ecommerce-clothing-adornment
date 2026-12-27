import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMarketingPublic } from "@/lib/marketing";
import { orderEventFor } from "@/lib/order-events";
import { OrderTracker } from "@/components/shop/order-tracker";
import { CheckCircle2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { LAST_ORDER_COOKIE } from "@/lib/cart";
import { getSite } from "@/lib/catalog";
import { formatBDT } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "অর্ডার সম্পন্ন", robots: { index: false } };

export default function OrderSuccessPage({ params }: PageProps<"/order/success/[orderNumber]">) {
  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Success params={params} />
      </Suspense>
    </div>
  );
}

// ফোন নম্বরের মাঝখান লুকানো: 017****5678
const maskPhone = (p: string) => p.slice(0, 3) + "****" + p.slice(-4);

async function Success({
  params,
}: {
  params: PageProps<"/order/success/[orderNumber]">["params"];
}) {
  const { orderNumber } = await params;
  // পুরো তথ্য শুধু যে ব্রাউজার থেকে অর্ডার হয়েছে সেখানে — অর্ডার নম্বর আন্দাজ করে অন্যের তথ্য দেখা যাবে না
  const mine = (await cookies()).get(LAST_ORDER_COOKIE)?.value === orderNumber;
  const order = mine
    ? await prisma.order.findUnique({ where: { orderNumber }, include: { items: true } })
    : null;
  const site = await getSite();
  // অনলাইন পেমেন্ট এখনো হয়নি — পেমেন্ট পেজে
  if (order && order.paymentMethod === "SSLCOMMERZ" && order.paymentStatus !== "PAID")
    redirect(`/order/pay/${orderNumber}`);
  const prepaid = !!order && order.paymentStatus === "PAID";
  const mk = await getMarketingPublic();
  const ev = order
    ? orderEventFor(
        order.paymentMethod === "SSLCOMMERZ" ? "paid" : "placed",
        order,
        mk.purchaseMode,
      )
    : null;

  return (
    <div className="bg-background rounded-2xl border p-6 text-center">
      <CheckCircle2 className="mx-auto size-14 text-emerald-600" strokeWidth={1.6} />
      {order && ev && (ev.name === "Purchase" || ev.name === "Lead") ? (
        <OrderTracker
          name={ev.name}
          eventId={ev.eventId}
          orderNumber={order.orderNumber}
          value={Number(order.total)}
          items={order.items.map((i) => ({
            id: i.variantId ?? i.productName,
            name: i.productName,
            price: Number(i.unitPrice),
            quantity: i.quantity,
          }))}
        />
      ) : null}
      <h1 className="font-display mt-3 text-2xl font-bold">ধন্যবাদ! অর্ডার পেয়েছি</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        অর্ডার নম্বর <span className="text-foreground font-semibold">{orderNumber}</span>
      </p>

      {order ? (
        <div className="mt-6 text-left">
          {prepaid ? (
            <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-950">
              <span className="font-medium">{formatBDT(order.total)}</span> পেমেন্ট পেয়েছি — অর্ডার
              কনফার্ম হয়েছে। পণ্য পাঠানোর সময়{" "}
              <span className="font-medium">{maskPhone(order.customerPhone)}</span> নম্বরে জানানো
              হবে। ডেলিভারিতে আর কোনো টাকা দিতে হবে না।
            </p>
          ) : (
            <p className="bg-shelf rounded-xl p-3 text-sm">
              শীঘ্রই <span className="font-medium">{maskPhone(order.customerPhone)}</span> নম্বরে ফোন
              করে অর্ডার কনফার্ম করা হবে। পণ্য হাতে পেয়ে{" "}
              <span className="font-medium">{formatBDT(order.total)}</span> পরিশোধ করবেন।
            </p>
          )}
          <ul className="mt-4 divide-y text-sm">
            {order.items.map((i) => (
              <li key={i.id} className="flex justify-between gap-3 py-2">
                <span>
                  {i.productName}
                  {i.variantInfo ? (
                    <span className="text-muted-foreground"> · {i.variantInfo}</span>
                  ) : null}
                  <span className="text-muted-foreground"> × {i.quantity}</span>
                </span>
                <span>{formatBDT(Number(i.unitPrice) * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-2 grid gap-1 border-t pt-3 text-sm">
            <div className="flex justify-between">
              <dt>ডেলিভারি</dt>
              <dd>{formatBDT(order.deliveryCharge)}</dd>
            </div>
            {Number(order.discount) > 0 ? (
              <div className="flex justify-between text-emerald-700">
                <dt>ছাড়</dt>
                <dd>−{formatBDT(order.discount)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between text-base font-bold">
              <dt>মোট ({prepaid ? "পরিশোধিত" : "ক্যাশ অন ডেলিভারি"})</dt>
              <dd>{formatBDT(order.total)}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <p className="text-muted-foreground mt-4 text-sm">অর্ডারের বিস্তারিত জানতে আমাদের ফোন করুন।</p>
      )}

      <p className="text-muted-foreground mt-6 text-sm">
        অর্ডার নম্বরটি লিখে রাখুন — পরে{" "}
        <Link
          href={`/track-order?order=${orderNumber}`}
          className="text-brand font-medium underline-offset-4 hover:underline"
        >
          অর্ডার ট্র্যাক
        </Link>{" "}
        পেজে অবস্থা দেখতে পারবেন।
      </p>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Link
          href="/products"
          className="bg-brand text-brand-ink grid h-11 place-items-center rounded-full font-medium"
        >
          আরো কেনাকাটা করুন
        </Link>
        {site.phone ? (
          <a
            href={`tel:${site.phone}`}
            className="grid h-11 place-items-center rounded-full border font-medium"
          >
            প্রশ্ন থাকলে ফোন করুন
          </a>
        ) : null}
      </div>
    </div>
  );
}
