import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { getSite } from "@/lib/catalog";
import { unitPrice } from "@/lib/pricing";
import { EDITABLE, STATUS_LABEL } from "@/lib/order-status";
import { Skeleton } from "@/components/ui/skeleton";
import { ManualOrderForm, type OrderFormInitial } from "@/components/admin/manual-order-form";

export const metadata: Metadata = { title: "অর্ডার এডিট" };

export default function EditOrderPage({ params }: PageProps<"/admin/orders/[id]/edit">) {
  return (
    <Suspense fallback={<Skeleton className="h-[700px] w-full" />}>
      <Edit params={params} />
    </Suspense>
  );
}

async function Edit({ params }: { params: PageProps<"/admin/orders/[id]/edit">["params"] }) {
  await requirePermission("orders:update");
  const { id } = await params;
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: {
        include: {
          variant: {
            include: {
              product: {
                select: {
                  basePrice: true,
                  salePrice: true,
                  images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!order) notFound();

  const back = (
    <Link
      href={`/admin/orders/${order.id}`}
      className="text-muted-foreground inline-flex items-center gap-1 text-sm"
    >
      <ArrowLeft className="size-4" /> {order.orderNumber}
    </Link>
  );
  const blocked = !EDITABLE.includes(order.status)
    ? `অর্ডারটি এখন "${STATUS_LABEL[order.status]}" — কুরিয়ারে দেওয়ার পর বা শেষ হওয়া অর্ডার বদলানো যায় না।`
    : order.items.some((i) => !i.variant)
      ? "এই অর্ডারের একটি পণ্য মুছে ফেলা হয়েছে, তাই এডিট করা যাচ্ছে না।"
      : null;
  if (blocked)
    return (
      <div className="grid gap-4">
        {back}
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">{blocked}</p>
      </div>
    );

  const site = await getSite();
  const addr = order.shippingAddress as { districtEn?: string; area?: string; address?: string };
  const initial: OrderFormInitial = {
    orderId: order.id,
    source: order.source,
    phone: order.customerPhone,
    name: order.customerName,
    district: addr.districtEn ?? "",
    dhakaArea:
      addr.districtEn === "Dhaka"
        ? order.deliveryZone === "SUB_DHAKA"
          ? "outskirts"
          : "city"
        : "",
    area: addr.area ?? "",
    address: addr.address ?? "",
    note: order.note ?? "",
    delivery: Number(order.deliveryCharge),
    discount: Number(order.discount),
    advance: Number(order.advancePaid),
    lines: order.items.map((i) => {
      const v = i.variant!;
      return {
        variantId: v.id,
        title: i.productName,
        variantInfo: i.variantInfo,
        sku: v.sku,
        price: unitPrice(v.price === null ? null : Number(v.price), {
          basePrice: Number(v.product.basePrice),
          salePrice: v.product.salePrice === null ? null : Number(v.product.salePrice),
        }),
        // এডিটের সময় এই অর্ডারের পরিমাণ স্টকে ফেরত ধরা হয়
        stock: v.stock + i.quantity,
        image: v.product.images[0]?.url ?? null,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
      };
    }),
  };

  return (
    <div className="grid gap-4">
      {back}
      <h1 className="text-2xl font-bold">অর্ডার এডিট</h1>
      <ManualOrderForm
        rates={{
          deliveryInsideDhaka: site.deliveryInsideDhaka,
          deliverySubDhaka: site.deliverySubDhaka,
          deliveryOutsideDhaka: site.deliveryOutsideDhaka,
        }}
        edit={initial}
      />
    </div>
  );
}
