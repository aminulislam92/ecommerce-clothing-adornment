import type { Metadata } from "next";
import { isDemo } from "@/lib/demo";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle, Pencil, Phone, Printer, Tag } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { adSourceLabel, isPaidMedium } from "@/lib/reports";
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { formatBDT } from "@/lib/format";
import { EDITABLE, NEXT_STATUS, STATUS_LABEL, STATUS_STYLE } from "@/lib/order-status";
import { ZONE_LABEL } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { OrderStatusChanger } from "@/components/admin/order-status-changer";
import { RETURN_STATUS_LABEL, RETURN_TONE } from "@/lib/returns";
import { OrderNoteForm } from "@/components/admin/order-note-form";
import { PaymentForm, RemovePaymentButton } from "@/components/admin/payment-form";
import { PAYMENT_LABEL, isGeneratedTranId } from "@/lib/payments";
import {
  BookCourierButtons,
  CheckFraudButton,
  RefreshCourierButton,
} from "@/components/admin/courier-actions";
import { BOOKABLE } from "@/lib/courier";
import { COURIER_LABEL, courierStatusLabel, type CourierId } from "@/lib/courier/types";
import { cachedCourierScore, ownHistory, riskLevel } from "@/lib/fraud";
import { getIntegrations, isPathaoReady, isSteadfastReady } from "@/lib/integrations";

const RISK_LABEL = {
  high: "ঝুঁকিপূর্ণ — আগে ফোন করে নিশ্চিত হোন, দরকারে অগ্রিম নিন",
  medium: "মাঝারি — কিছু অর্ডার বাতিল/ফেরত হয়েছে",
  low: "ভরসাযোগ্য কাস্টমার",
  new: "নতুন কাস্টমার — আগের কোনো রেকর্ড নেই",
} as const;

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
      courierEvents: { orderBy: { createdAt: "desc" }, take: 20 },
      returns: {
        orderBy: { createdAt: "desc" },
        select: { id: true, number: true, type: true, status: true },
      },
      payments: { orderBy: { createdAt: "desc" } },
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
  const [previous, blocked, own, courierScore, integ] = await Promise.all([
    prisma.order.count({ where: { customerPhone: order.customerPhone, id: { not: order.id } } }),
    prisma.blockedPhone.findUnique({ where: { phone: order.customerPhone } }),
    ownHistory(order.customerPhone, order.id),
    cachedCourierScore(order.customerPhone),
    getIntegrations(),
  ]);
  const risk = riskLevel(own, courierScore?.data ?? null);
  const canUpdate = can(user.role, "orders:update");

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
        {order.utmSource ? (
          <p className="text-muted-foreground mt-1 text-sm">
            এসেছেন: <span className="text-foreground">{adSourceLabel(order.utmSource)}</span>
            {isPaidMedium(order.utmMedium) ? " (বিজ্ঞাপন)" : ""}
            {order.utmCampaign ? ` · ক্যাম্পেইন ${order.utmCampaign}` : ""}
          </p>
        ) : null}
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

      {order.returns.length || (canUpdate && order.status === "DELIVERED") ? (
        <Card title="কাস্টমারের ফেরত / বদল">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {order.returns.map((r) => (
              <Link
                key={r.id}
                href={`/admin/returns/${r.id}`}
                className="flex items-center gap-1.5 rounded-full border px-3 py-1"
              >
                <span className="font-mono">{r.number}</span>
                <span>{r.type === "EXCHANGE" ? "বদল" : "ফেরত"}</span>
                <span className={cn("rounded-full px-1.5 text-xs", RETURN_TONE[r.status])}>
                  {RETURN_STATUS_LABEL[r.status]}
                </span>
              </Link>
            ))}
            {canUpdate && order.status === "DELIVERED" ? (
              <Link
                href={`/admin/returns/new?order=${order.id}`}
                className="bg-primary text-primary-foreground rounded-full px-3 py-1.5 font-medium"
              >
                ফেরত / বদল নিন
              </Link>
            ) : null}
          </div>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="কুরিয়ার">
          {order.courierConsignmentId ? (
            <div className="grid gap-3 text-sm">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-medium">
                  {COURIER_LABEL[order.courierName as CourierId] ?? order.courierName}
                </span>
                <span className="text-muted-foreground">
                  কনসাইনমেন্ট {order.courierConsignmentId}
                </span>
                {order.courierTrackingId ? (
                  order.courierName === "steadfast" ? (
                    <a
                      href={`https://steadfast.com.bd/t/${order.courierTrackingId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      ট্র্যাকিং {order.courierTrackingId}
                    </a>
                  ) : (
                    <span>ট্র্যাকিং {order.courierTrackingId}</span>
                  )
                ) : null}
              </div>
              <p className="bg-shelf rounded-lg px-3 py-2">
                এখন: <span className="font-medium">{courierStatusLabel(order.courierStatus)}</span>
              </p>
              {canUpdate ? <RefreshCourierButton orderId={order.id} /> : null}
              <ol className="grid gap-2 border-l pl-4">
                {order.courierEvents.map((e) => (
                  <li key={e.id} className="relative">
                    <span
                      className="bg-primary/60 absolute top-1.5 -left-[21px] size-2.5 rounded-full"
                      aria-hidden
                    />
                    <p>
                      {courierStatusLabel(e.status)}
                      {e.message ? (
                        <span className="text-muted-foreground"> — {e.message}</span>
                      ) : null}
                    </p>
                    <p className="text-muted-foreground text-xs">{dateFmt.format(e.createdAt)}</p>
                  </li>
                ))}
              </ol>
            </div>
          ) : canUpdate && (BOOKABLE as readonly string[]).includes(order.status) ? (
            <BookCourierButtons
              orderId={order.id}
              ready={{
                steadfast: isDemo() || isSteadfastReady(integ),
                pathao: isDemo() || isPathaoReady(integ),
              }}
              preferred={integ.defaultCourier}
            />
          ) : (
            <p className="text-muted-foreground text-sm">
              {order.status === "PENDING" || order.status === "ON_HOLD"
                ? "কনফার্ম করার পর কুরিয়ারে বুক করা যাবে।"
                : "এই অর্ডার কুরিয়ারে বুক করা হয়নি।"}
            </p>
          )}
        </Card>

        <Card title="কাস্টমার যাচাই">
          <p
            className={cn(
              "rounded-lg px-3 py-2 text-sm font-medium",
              risk === "high"
                ? "bg-rose-100 text-rose-900"
                : risk === "medium"
                  ? "bg-amber-100 text-amber-900"
                  : risk === "low"
                    ? "bg-emerald-100 text-emerald-900"
                    : "bg-sky-50 text-sky-900",
            )}
          >
            {RISK_LABEL[risk]}
          </p>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
            {[
              ["আগের অর্ডার", own.orders],
              ["ডেলিভারড", own.delivered],
              ["বাতিল/ফেরত", own.failed],
            ].map(([label, n]) => (
              <div key={label} className="rounded-lg border p-2">
                <dt className="text-muted-foreground text-xs">{label}</dt>
                <dd className="text-lg font-bold">{n}</dd>
              </div>
            ))}
          </dl>
          <p className="text-muted-foreground mt-1 text-xs">এই দোকানে</p>
          <div className="mt-3 grid gap-2 text-sm">
            {courierScore ? (
              <p>
                কুরিয়ার নেটওয়ার্কে:{" "}
                <span className="font-medium">{courierScore.data.delivered}টি ডেলিভারড</span>,{" "}
                <span className="font-medium">{courierScore.data.cancelled}টি বাতিল</span>
                {courierScore.data.deliveryRatio !== null
                  ? ` · সফলতা ${Math.round(Number(courierScore.data.deliveryRatio) * (Number(courierScore.data.deliveryRatio) <= 1 ? 100 : 1))}%`
                  : ""}
                <span className="text-muted-foreground block text-xs">
                  {dateFmt.format(courierScore.checkedAt)}-এর তথ্য
                </span>
              </p>
            ) : null}
            {!courierScore?.fresh ? (
              <CheckFraudButton
                phone={order.customerPhone}
                label={courierScore ? "কুরিয়ার রেকর্ড আবার দেখুন" : "কুরিয়ার নেটওয়ার্কে রেকর্ড দেখুন"}
              />
            ) : null}
          </div>
        </Card>
      </div>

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
                {PAYMENT_LABEL[order.paymentMethod]} ·{" "}
                {order.paymentStatus === "PAID" ? "পরিশোধিত" : "বাকি"}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card title="পেমেন্ট">
        {order.payments.length > 0 ? (
          <ul className="mb-3 divide-y text-sm">
            {order.payments.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{PAYMENT_LABEL[p.gateway]}</span>
                  {p.status !== "PAID" ? (
                    <span
                      className={cn(
                        "ml-2 rounded-full px-2 py-0.5 text-xs",
                        p.status === "FAILED"
                          ? "bg-rose-100 text-rose-900"
                          : "bg-amber-100 text-amber-900",
                      )}
                    >
                      {p.status === "FAILED" ? "ব্যর্থ" : "অপেক্ষায়"}
                    </span>
                  ) : null}
                  {!isGeneratedTranId(p.tranId) ? (
                    <span className="text-muted-foreground"> · TrxID {p.tranId}</span>
                  ) : null}
                  <span className="text-muted-foreground block text-xs">
                    {dateFmt.format(p.createdAt)}
                    {p.note ? ` · ${p.note}` : ""}
                  </span>
                </span>
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    p.status !== "PAID" && "text-muted-foreground line-through",
                  )}
                >
                  {formatBDT(p.amount)}
                </span>
                {p.createdById && can(user.role, "settings:manage") ? (
                  <RemovePaymentButton id={p.id} />
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground mb-3 text-sm">
            বিকাশ/নগদে অগ্রিম নিলে এখানে যোগ করুন — কুরিয়ারে তোলার টাকা নিজে থেকে কমে যাবে।
          </p>
        )}
        {canUpdate && order.status !== "CANCELLED" ? (
          <PaymentForm
            orderId={order.id}
            due={Math.max(0, Number(order.total) - Number(order.advancePaid))}
          />
        ) : null}
      </Card>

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
