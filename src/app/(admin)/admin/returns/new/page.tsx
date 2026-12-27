import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { CreateReturnForm } from "@/components/admin/return-forms";

export const metadata: Metadata = { title: "ফেরত / বদল" };
type SP = Record<string, string | string[] | undefined>;

export default function NewReturnPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Form searchParams={searchParams} />
    </Suspense>
  );
}

async function Form({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("orders:update");
  const sp = await searchParams;
  const orderId = typeof sp.order === "string" ? sp.order.slice(0, 40) : "";
  const order = orderId
    ? await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } })
    : null;
  if (!order) notFound();
  const used = await prisma.orderReturnItem.groupBy({
    by: ["orderItemId"],
    where: { ret: { orderId: order.id, status: { not: "CANCELLED" } } },
    _sum: { quantity: true },
  });
  const usedBy = new Map(used.map((u) => [u.orderItemId, u._sum.quantity ?? 0]));
  return (
    <>
      <PageHeader
        title="ফেরত / বদল"
        description={`অর্ডার ${order.orderNumber} · ${order.customerName} · ${order.customerPhone}`}
      />
      {order.status !== "DELIVERED" ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm">
          শুধু ডেলিভারি হওয়া অর্ডারে ফেরত/বদল নেওয়া যায়।{" "}
          <Link href={`/admin/orders/${order.id}`} className="text-primary underline">
            অর্ডারে ফিরুন
          </Link>
        </p>
      ) : (
        <section className="bg-background max-w-2xl rounded-xl border p-4">
          <CreateReturnForm
            orderId={order.id}
            items={order.items.map((i) => ({
              id: i.id,
              title: i.productName,
              label: i.variantInfo,
              quantity: i.quantity,
              left: i.quantity - (usedBy.get(i.id) ?? 0),
              unitPrice: Number(i.unitPrice),
            }))}
          />
        </section>
      )}
    </>
  );
}
