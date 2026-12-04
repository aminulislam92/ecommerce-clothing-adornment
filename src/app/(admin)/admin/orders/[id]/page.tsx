import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle, Pencil, Phone, Printer, Tag } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { formatBDT } from "@/lib/format";
import { EDITABLE, NEXT_STATUS, STATUS_LABEL, STATUS_STYLE } from "@/lib/order-status";
import { ZONE_LABEL } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { OrderStatusChanger } from "@/components/admin/order-status-changer";
import { OrderNoteForm } from "@/components/admin/order-note-form";

export const metadata: Metadata = { title: "অর্ডারের বিস্তারিত" };

export default function OrderDetailPage({ params }: PageProps<"/admin/orders/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <OrderDetail params={params} />
    </Suspense>
  );
}

const SOURCE_LABEL: Record<string, string> = {
  WEBSITE: "ওয়েবসাইট",
  FACEBOOK: "ফেসবুক",
  MESSENGER: "মেসেঞ্জার",
  WHATSAPP: "WhatsApp",
  PHONE: "ফোন",
  INSTAGRAM: "ইনস্টাগ্রাম",
  TIKTOK: "টিকটক",
  OTHER: "অন্যান্য",
};

const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Dhaka",
});

function Card({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("bg-background rounded-xl border p-4", className)}>
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

async function OrderDetail({ params }: { params: PageProps<"/admin/orders/[id]">["params"] }) {
  const user = await requirePermission("orders:view");
  const { id } = await params;
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: true,
      coupon: { select: { code: true } },
      createdBy: { select: { name: true } },
      activity: { orderBy: { createdAt: "desc" }, include: { user: { select: { name: true } } } },
    },
  });
  if (!order) notFound();

  const addr = order.shippingAddress as {
    division?: string;
    district?: string;
    area?: string;
    address?: string;
  };
  const addressText = [addr.address, addr.area, addr.district].filter(Boolean).join(", ");
  const [previous, blocked] = await Promise.all([
    prisma.order.count({ where: { customerPhone: order.customerPhone, id: { not: order.id } } }),
    prisma.blockedPhone.findUnique({ where: { phone: order.customerPhone } }),
  ]);

  return (
    <div className="grid gap-4">
      <div>
        <Link
          href="/admin/orders"
          className="text-muted-foreground inline-flex items-center gap-1 text-sm"
        >
          <ArrowLeft className="size-4" /> সব অর্ডার
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{order.orderNumber}</h1>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-sm font-medium",
              STATUS_STYLE[order.status],
            )}
          >
            {STATUS_LABEL[order.status]}
          </span>
        </div>
        <p className="text-muted-foreground mt-1 text-sm">
          {dateFmt.format(order.createdAt)} · {SOURCE_LABEL[order.source]} থেকে
          {order.createdBy?.name ? ` · তুলেছেন ${order.createdBy.name}` : ""}
        </p>
        <Link
          href={`/admin/orders/${order.id}/invoice`}
          target="_blank"
          className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium"
        >
          <Printer className="size-4" /> ইনভয়েস প্রিন্ট
        </Link>
        <Link
          href={`/admin/labels?ids=${order.id}`}
          target="_blank"
          className="mt-3 ml-2 inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium"
        >
          <Tag className="size-4" /> লেবেল
        </Link>
        {can(user.role, "orders:update") && EDITABLE.includes(order.status) ? (
          <Link
            href={`/admin/orders/${order.id}/edit`}
            className="mt-3 ml-2 inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium"
          >
            <Pencil className="size-4" /> এডিট
          </Link>
        ) : null}
      </div>

      {order.status === "RETURN_PENDING" ? (
        <Link
          href="/admin/returns"
          className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900"
        >
          পার্সেল হাতে পেলে <span className="font-semibold underline">রিটার্ন পেজ</span> থেকে রিসিভ
          করুন — ভালো থাকলে স্টকে ফিরবে।
        </Link>
      ) : null}

      {can(user.role, "orders:update") ? (
        <Card title="অবস্থা বদলান">
          <OrderStatusChanger id={order.id} next={NEXT_STATUS[order.status]} />
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="কাস্টমার">
          <Link
            href={`/admin/customers/${order.customerPhone}`}
            className="font-medium underline-offset-4 hover:underline"
          >
            {order.customerName}
          </Link>
          {blocked ? (
            <p className="mt-1 rounded-md bg-rose-100 px-2 py-1 text-xs font-medium text-rose-900">
              এই নম্বরটি ব্লক করা আছে
            </p>
          ) : null}
          <p className="text-muted-foreground text-sm">
            {order.customerPhone}
            {previous > 0 ? ` · আগে ${previous}টি অর্ডার` : " · প্রথম অর্ডার"}
          </p>
          <p className="mt-2 text-sm">{addressText}</p>
          <p className="text-muted-foreground text-xs">
            {addr.division ? `${addr.division} বিভাগ · ` : ""}
            {ZONE_LABEL[order.deliveryZone]}
          </p>
          {order.note ? (
            <p className="bg-shelf mt-3 rounded-lg p-2 text-sm">
              <span className="font-medium">নোট:</span> {order.note}
            </p>
          ) : null}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a
              href={`tel:${order.customerPhone}`}
              className="bg-primary text-primary-foreground flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-medium"
            >
              <Phone className="size-4" /> ফোন করুন
            </a>
            <a
              href={`https://wa.me/88${order.customerPhone}?text=${encodeURIComponent(`আসসালামু আলাইকুম ${order.customerName}, আপনার অর্ডার ${order.orderNumber} (${formatBDT(order.total)}) কনফার্ম করতে মেসেজ দিচ্ছি।`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 items-center justify-center gap-2 rounded-lg border text-sm font-medium"
            >
              <MessageCircle className="size-4" /> WhatsApp
            </a>
          </div>
        </Card>

        <Card title="পণ্য">
          <ul className="divide-y text-sm">
            {order.items.map((i) => (
              <li key={i.id} className="flex justify-between gap-3 py-2">
                <span>
                  {i.productName}
                  {i.variantInfo ? (
                    <span className="text-muted-foreground block text-xs">{i.variantInfo}</span>
                  ) : null}
                </span>
                <span className="text-right whitespace-nowrap">
                  {i.quantity} × {formatBDT(i.unitPrice)}
                  <span className="block font-medium">
                    {formatBDT(Number(i.unitPrice) * i.quantity)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-2 grid gap-1 border-t pt-2 text-sm">
            <div className="flex justify-between">
              <dt>সাবটোটাল</dt>
              <dd>{formatBDT(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>ডেলিভারি</dt>
              <dd>{formatBDT(order.deliveryCharge)}</dd>
            </div>
            {Number(order.discount) > 0 ? (
              <div className="flex justify-between">
                <dt>ছাড়{order.coupon ? ` (${order.coupon.code})` : ""}</dt>
                <dd>−{formatBDT(order.discount)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between text-base font-bold">
              <dt>মোট</dt>
              <dd>{formatBDT(order.total)}</dd>
            </div>
            {Number(order.advancePaid) > 0 ? (
              <>
                <div className="flex justify-between">
                  <dt>অগ্রিম পেয়েছেন</dt>
                  <dd>−{formatBDT(order.advancePaid)}</dd>
                </div>
                <div className="bg-shelf flex justify-between rounded-md px-2 py-1 font-semibold">
                  <dt>কুরিয়ারে তুলবে</dt>
                  <dd>{formatBDT(Math.max(0, Number(order.total) - Number(order.advancePaid)))}</dd>
                </div>
              </>
            ) : null}
            <div className="text-muted-foreground flex justify-between text-xs">
              <dt>পেমেন্ট</dt>
              <dd>
                {order.paymentMethod === "COD" ? "ক্যাশ অন ডেলিভারি" : order.paymentMethod} ·{" "}
                {order.paymentStatus === "PAID" ? "পরিশোধিত" : "বাকি"}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card title="নোট ও ইতিহাস">
        {can(user.role, "orders:update") ? <OrderNoteForm id={order.id} /> : null}
        <ol className="mt-4 grid gap-3 border-l pl-4">
          {order.activity.map((a) => (
            <li key={a.id} className="relative text-sm">
              <span
                className={cn(
                  "absolute top-1.5 -left-[21px] size-2.5 rounded-full",
                  a.kind === "NOTE"
                    ? "bg-amber-500"
                    : a.kind === "EDITED"
                      ? "bg-sky-500"
                      : "bg-muted-foreground/50",
                )}
                aria-hidden
              />
              <p className={cn(a.kind === "NOTE" && "font-medium")}>{a.message}</p>
              <p className="text-muted-foreground text-xs">
                {dateFmt.format(a.createdAt)}
                {a.user?.name ? ` · ${a.user.name}` : ""}
              </p>
            </li>
          ))}
          {order.activity.length === 0 ? (
            <li className="text-muted-foreground text-sm">এখনো কোনো নোট নেই।</li>
          ) : null}
        </ol>
      </Card>
    </div>
  );
}
