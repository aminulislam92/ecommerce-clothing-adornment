import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/dal";
import { toCustomerOrder } from "@/lib/order-view";
import { Skeleton } from "@/components/ui/skeleton";
import { OrderStatusView } from "@/components/shop/order-status-view";

export const metadata: Metadata = { title: "অর্ডারের বিস্তারিত", robots: { index: false } };

export default function AccountOrderPage({ params }: PageProps<"/account/orders/[orderNumber]">) {
  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <Link
        href="/account"
        className="text-muted-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> আমার অ্যাকাউন্ট
      </Link>
      <Suspense fallback={<Skeleton className="mt-4 h-96 w-full rounded-2xl" />}>
        <Detail params={params} />
      </Suspense>
    </div>
  );
}

async function Detail({
  params,
}: {
  params: PageProps<"/account/orders/[orderNumber]">["params"];
}) {
  const { orderNumber } = await params;
  const user = await requireUser(`/account/orders/${encodeURIComponent(orderNumber)}`);
  // নিজের অর্ডার ছাড়া অন্য কারো অর্ডার দেখা যাবে না
  const order = await prisma.order.findFirst({
    where: { orderNumber, userId: user.id },
    include: { items: true },
  });
  if (!order) notFound();
  return (
    <section className="bg-background mt-4 rounded-2xl border p-4">
      <OrderStatusView order={toCustomerOrder(order)} />
    </section>
  );
}
