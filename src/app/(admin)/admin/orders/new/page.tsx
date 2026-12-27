import type { Metadata } from "next";
import { Suspense } from "react";
import { requirePermission } from "@/lib/dal";
import { getSite } from "@/lib/catalog";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { ManualOrderForm, type OrderFormInitial } from "@/components/admin/manual-order-form";
import { prisma } from "@/lib/prisma";
import { searchVariantsByIds } from "@/lib/order-variants";

export const metadata: Metadata = { title: "নতুন অর্ডার" };

export default function NewOrderPage({ searchParams }: PageProps<"/admin/orders/new">) {
  return (
    <>
      <PageHeader
        title="নতুন অর্ডার"
        description="ফেসবুক, মেসেঞ্জার বা ফোনে আসা অর্ডার এখানে তুলুন — স্টক নিজে থেকে কমবে।"
      />
      <Suspense fallback={<Skeleton className="h-[700px] w-full" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Form({
  searchParams,
}: {
  searchParams: PageProps<"/admin/orders/new">["searchParams"];
}) {
  await requirePermission("orders:update");
  const sp = await searchParams;
  const from = typeof sp.from === "string" ? sp.from.slice(0, 40) : null;
  const exchange = typeof sp.exchange === "string" ? sp.exchange.slice(0, 40) : null;
  const [site, prefill] = await Promise.all([
    getSite(),
    exchange ? exchangePrefill(exchange) : from ? draftPrefill(from) : null,
  ]);
  return (
    <ManualOrderForm
      rates={{
        deliveryInsideDhaka: site.deliveryInsideDhaka,
        deliverySubDhaka: site.deliverySubDhaka,
        deliveryOutsideDhaka: site.deliveryOutsideDhaka,
      }}
      prefill={prefill ?? undefined}
      exchangeFor={exchange && prefill ? exchange : undefined}
    />
  );
}

/** অসম্পূর্ণ চেকআউট থেকে ফর্ম পূরণ — স্টক ও দাম এখনকারটাই */
async function draftPrefill(id: string): Promise<Partial<OrderFormInitial> | null> {
  const d = await prisma.incompleteCheckout.findUnique({ where: { id } });
  if (!d) return null;
  const items = d.items as { variantId: string; quantity: number }[];
  const variants = await searchVariantsByIds(items.map((i) => i.variantId));
  return {
    source: "PHONE",
    phone: d.phone,
    name: d.name ?? "",
    district: d.district ?? "",
    area: d.area ?? "",
    address: d.address ?? "",
    lines: items
      .map((i) => {
        const v = variants.find((x) => x.variantId === i.variantId);
        return v ? { ...v, quantity: i.quantity, unitPrice: v.price } : null;
      })
      .filter((l): l is NonNullable<typeof l> => !!l),
  };
}

/** কাস্টমারের বদল — আগের অর্ডারের ঠিকানা দিয়ে নতুন অর্ডার, পণ্য মালিক বাছাই করেন */
async function exchangePrefill(id: string): Promise<Partial<OrderFormInitial> | null> {
  const r = await prisma.orderReturn.findUnique({
    where: { id },
    include: { order: true },
  });
  if (!r || r.type !== "EXCHANGE" || r.exchangeOrderId || r.status === "CANCELLED") return null;
  const o = r.order;
  const addr = o.shippingAddress as { districtEn?: string; area?: string; address?: string };
  return {
    source: o.source === "WEBSITE" ? "PHONE" : (o.source as OrderFormInitial["source"]),
    phone: o.customerPhone,
    name: o.customerName,
    district: addr.districtEn ?? "",
    dhakaArea:
      o.deliveryZone === "INSIDE_DHAKA"
        ? "city"
        : o.deliveryZone === "SUB_DHAKA" && addr.districtEn === "Dhaka"
          ? "outskirts"
          : "",
    area: addr.area ?? "",
    address: addr.address ?? "",
    note: `বদল — ${r.number} (আগের অর্ডার ${o.orderNumber})`,
    lines: [],
  };
}
