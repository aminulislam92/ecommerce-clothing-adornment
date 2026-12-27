import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Printer } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { landedUnitCost, PAYMENT_METHOD_LABEL } from "@/lib/purchases";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { PurchaseBadge } from "@/components/admin/purchase-badge";
import {
  DeletePaymentButton,
  PaymentForm,
  PurchaseForm,
  PurchaseStatusActions,
  ReceiveForm,
} from "@/components/admin/purchase-forms";

export const metadata: Metadata = { title: "ক্রয়" };

const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});
const n = (v: number) => v.toLocaleString("bn-BD");
const tk = (v: number) => `৳${Math.round(v).toLocaleString("bn-BD")}`;

export default function PurchasePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("purchases:manage");
  const { id } = await params;
  const pur = await prisma.purchase.findUnique({
    where: { id },
    include: {
      supplier: { select: { id: true, name: true, phone: true } },
      items: {
        orderBy: { title: "asc" },
        include: {
          variant: {
            select: {
              stock: true,
              costPrice: true,
              product: {
                select: {
                  images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
                },
              },
            },
          },
        },
      },
      payments: { orderBy: { paidAt: "desc" } },
    },
  });
  if (!pur) notFound();

  const anyReceived = pur.items.some((i) => i.received > 0);
  const editable = ["DRAFT", "ORDERED"].includes(pur.status) && !anyReceived;
  const subtotal = Number(pur.subtotal);
  const extra = Number(pur.extraCost);
  const discount = Number(pur.discount);
  const total = Number(pur.total);
  const paid = pur.payments.reduce((s, p) => s + Number(p.amount), 0);
  const due = Math.round((total - paid) * 100) / 100;

  const header = (
    <PageHeader
      title={`ক্রয় ${pur.number}`}
      description={`${pur.supplier?.name ?? "সাপ্লায়ার নেই"} · তৈরি ${dateFmt.format(pur.createdAt)}${pur.expectedAt ? ` · আসার কথা ${dateFmt.format(pur.expectedAt)}` : ""}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <PurchaseBadge status={pur.status} />
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href={`/admin/purchases/${pur.id}/print`} target="_blank" />}
          >
            <Printer /> প্রিন্ট
          </Button>
        </div>
      }
    />
  );

  if (editable) {
    const suppliers = await prisma.supplier.findMany({
      where: { OR: [{ isActive: true }, { id: pur.supplierId ?? "" }] },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
    return (
      <>
        {header}
        <div className="grid gap-6">
          <PurchaseForm
            purchaseId={pur.id}
            status={pur.status}
            suppliers={suppliers}
            initial={{
              supplierId: pur.supplierId ?? "",
              expectedAt: pur.expectedAt ? pur.expectedAt.toISOString().slice(0, 10) : "",
              extraCost: extra ? String(extra) : "",
              discount: discount ? String(discount) : "",
              note: pur.note ?? "",
              lines: pur.items
                .filter((i) => i.variantId)
                .map((i) => ({
                  variantId: i.variantId!,
                  title: i.title,
                  label: i.label,
                  sku: i.sku,
                  stock: i.variant?.stock ?? 0,
                  costPrice: i.variant?.costPrice ? Number(i.variant.costPrice) : null,
                  image: i.variant?.product.images[0]?.url ?? null,
                  quantity: String(i.quantity),
                  unitCost: i.unitCost.toString(),
                })),
            }}
          />
          {pur.status === "ORDERED" ? (
            <section className="bg-background grid gap-3 rounded-xl border p-4">
              <h2 className="font-semibold">মাল এসেছে?</h2>
              <ReceiveForm
                purchaseId={pur.id}
                items={pur.items.map((i) => ({
                  id: i.id,
                  title: i.title,
                  label: i.label,
                  sku: i.sku,
                  quantity: i.quantity,
                  received: i.received,
                  unitCost: Number(i.unitCost),
                }))}
                subtotal={subtotal}
                extraCost={extra}
                discount={discount}
              />
            </section>
          ) : null}
          {pur.supplier && pur.status === "ORDERED" ? (
            <Payments pur={pur} paid={paid} due={due} />
          ) : null}
          <PurchaseStatusActions purchaseId={pur.id} status={pur.status} received={anyReceived} />
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="grid content-start gap-6">
          <section className="bg-background overflow-x-auto rounded-xl border p-4">
            <h2 className="mb-2 font-semibold">পণ্য</h2>
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-muted-foreground text-left">
                <tr>
                  <th className="py-1 font-normal">পণ্য</th>
                  <th className="py-1 text-right font-normal">অর্ডার</th>
                  <th className="py-1 text-right font-normal">এসেছে</th>
                  <th className="py-1 text-right font-normal">কেনা দাম</th>
                  <th className="py-1 text-right font-normal">আসল কেনা দাম</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {pur.items.map((i) => (
                  <tr key={i.id}>
                    <td className="py-1.5">
                      <p className="font-medium">{i.title}</p>
                      <p className="text-muted-foreground text-xs">
                        {i.label ? `${i.label} · ` : ""}
                        <span className="font-mono">{i.sku}</span>
                      </p>
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{n(i.quantity)}</td>
                    <td
                      className={cn(
                        "py-1.5 text-right tabular-nums",
                        i.received < i.quantity ? "text-amber-700" : "text-emerald-700",
                      )}
                    >
                      {n(i.received)}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{tk(Number(i.unitCost))}</td>
                    <td className="py-1.5 text-right tabular-nums">
                      {tk(landedUnitCost(Number(i.unitCost), subtotal, extra, discount))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          {["ORDERED", "PARTIAL"].includes(pur.status) ? (
            <section className="bg-background grid gap-3 rounded-xl border p-4">
              <h2 className="font-semibold">বাকি মাল বুঝে নিন</h2>
              <ReceiveForm
                purchaseId={pur.id}
                items={pur.items.map((i) => ({
                  id: i.id,
                  title: i.title,
                  label: i.label,
                  sku: i.sku,
                  quantity: i.quantity,
                  received: i.received,
                  unitCost: Number(i.unitCost),
                }))}
                subtotal={subtotal}
                extraCost={extra}
                discount={discount}
              />
            </section>
          ) : null}
          {pur.note ? (
            <section className="bg-background rounded-xl border p-4 text-sm whitespace-pre-line">
              <h2 className="mb-1 font-semibold">নোট</h2>
              {pur.note}
            </section>
          ) : null}
          <PurchaseStatusActions purchaseId={pur.id} status={pur.status} received={anyReceived} />
        </div>
        <div className="grid content-start gap-6">
          <section className="bg-background grid gap-2 rounded-xl border p-4 text-sm">
            <h2 className="font-semibold">হিসাব</h2>
            <Row k="পণ্যের দাম" v={tk(subtotal)} />
            {extra ? <Row k="গাড়ি ভাড়া / অন্য খরচ" v={tk(extra)} /> : null}
            {discount ? <Row k="ছাড়" v={`−${tk(discount)}`} /> : null}
            <Row k="মোট" v={tk(total)} strong />
            <Row k="দেওয়া হয়েছে" v={tk(paid)} />
            <Row
              k="বাকি"
              v={tk(Math.max(0, due))}
              strong
              tone={due > 0 ? "text-amber-700" : "text-emerald-700"}
            />
          </section>
          {pur.supplier && pur.status !== "CANCELLED" ? (
            <Payments pur={pur} paid={paid} due={due} />
          ) : null}
        </div>
      </div>
    </>
  );
}

function Row({ k, v, strong, tone }: { k: string; v: string; strong?: boolean; tone?: string }) {
  return (
    <div className={cn("flex justify-between", strong && "border-t pt-2 font-semibold")}>
      <span>{k}</span>
      <span className={cn("tabular-nums", tone)}>{v}</span>
    </div>
  );
}

function Payments({
  pur,
  paid,
  due,
}: {
  pur: {
    id: string;
    supplier: { id: string; name: string } | null;
    payments: { id: string; amount: unknown; method: string; paidAt: Date; note: string | null }[];
  };
  paid: number;
  due: number;
}) {
  return (
    <section className="bg-background grid gap-3 rounded-xl border p-4">
      <h2 className="font-semibold">
        সাপ্লায়ারকে টাকা{" "}
        <span className="text-muted-foreground text-sm font-normal">(দেওয়া {tk(paid)})</span>
      </h2>
      {pur.payments.length ? (
        <ul className="divide-y text-sm">
          {pur.payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
              <span>
                {dateFmt.format(p.paidAt)} · {PAYMENT_METHOD_LABEL[p.method] ?? p.method}
                {p.note ? <span className="text-muted-foreground"> — {p.note}</span> : null}
              </span>
              <span className="flex items-center gap-1">
                <span className="font-medium tabular-nums">{tk(Number(p.amount))}</span>
                <DeletePaymentButton id={p.id} label={`${tk(Number(p.amount))} পরিশোধ`} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {pur.supplier ? (
        <PaymentForm supplierId={pur.supplier.id} purchaseId={pur.id} due={Math.max(0, due)} />
      ) : null}
    </section>
  );
}
