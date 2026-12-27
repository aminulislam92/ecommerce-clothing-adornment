import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle, Phone } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { BD_PHONE_REGEX, formatBDT } from "@/lib/format";
import { STATUS_LABEL, STATUS_STYLE } from "@/lib/order-status";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { BlockPhone } from "@/components/admin/block-phone";

export const metadata: Metadata = { title: "কাস্টমার" };

export default function CustomerPage({ params }: PageProps<"/admin/customers/[phone]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Customer params={params} />
    </Suspense>
  );
}

const dateFmt = new Intl.DateTimeFormat("bn-BD", { dateStyle: "medium", timeZone: "Asia/Dhaka" });

async function Customer({ params }: { params: PageProps<"/admin/customers/[phone]">["params"] }) {
  const user = await requirePermission("customers:view");
  const { phone } = await params;
  if (!BD_PHONE_REGEX.test(phone)) notFound();
  const [orders, block, account] = await Promise.all([
    prisma.order.findMany({
      where: { customerPhone: phone },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        status: true,
        total: true,
        createdAt: true,
        shippingAddress: true,
      },
    }),
    prisma.blockedPhone.findUnique({
      where: { phone },
      include: { createdBy: { select: { name: true } } },
    }),
    prisma.user.findUnique({
      where: { phone },
      select: { id: true, name: true, email: true, createdAt: true },
    }),
  ]);
  if (orders.length === 0 && !block && !account) notFound();

  const delivered = orders.filter((o) => o.status === "DELIVERED");
  const failed = orders.filter((o) =>
    ["CANCELLED", "RETURN_PENDING", "RETURNED"].includes(o.status),
  ).length;
  const spent = delivered.reduce((s, o) => s + Number(o.total), 0);
  const name = orders[0]?.customerName ?? account?.name ?? phone;
  const addr = (orders[0]?.shippingAddress ?? {}) as {
    address?: string;
    area?: string;
    district?: string;
  };
  const finished = delivered.length + failed;
  const rate = finished ? Math.round((delivered.length / finished) * 100) : null;

  return (
    <div className="grid gap-4">
      <div>
        <Link
          href="/admin/customers"
          className="text-muted-foreground inline-flex items-center gap-1 text-sm"
        >
          <ArrowLeft className="size-4" /> সব কাস্টমার
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{name}</h1>
        <p className="text-muted-foreground text-sm">
          {phone}
          {account ? ` · অ্যাকাউন্ট আছে (${dateFmt.format(account.createdAt)} থেকে)` : ""}
          {account && can(user.role, "users:view") ? (
            <>
              {" · "}
              <Link href={`/admin/users/${account.id}`} className="text-primary underline">
                অ্যাকাউন্ট দেখুন
              </Link>
            </>
          ) : null}
        </p>
        {addr.address ? (
          <p className="mt-1 text-sm">
            {[addr.address, addr.area, addr.district].filter(Boolean).join(", ")}
          </p>
        ) : null}
        <div className="mt-3 flex gap-2">
          <a
            href={`tel:${phone}`}
            className="bg-primary text-primary-foreground inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium"
          >
            <Phone className="size-4" /> ফোন
          </a>
          <a
            href={`https://wa.me/88${phone}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium"
          >
            <MessageCircle className="size-4" /> WhatsApp
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["মোট অর্ডার", String(orders.length)],
          ["ডেলিভারড", String(delivered.length)],
          ["বাতিল/ফেরত", String(failed)],
          ["সফলতার হার", rate === null ? "—" : `${rate}%`],
        ].map(([label, value]) => (
          <div key={label} className="bg-background rounded-xl border p-3">
            <p className="text-muted-foreground text-xs">{label}</p>
            <p className="text-xl font-bold">{value}</p>
          </div>
        ))}
      </div>
      <p className="text-muted-foreground text-sm">
        ডেলিভারড অর্ডারে মোট কেনাকাটা {formatBDT(spent)}
      </p>

      {can(user.role, "orders:update") ? (
        <section
          className={cn(
            "rounded-xl border p-4",
            block ? "border-rose-300 bg-rose-50" : "bg-background",
          )}
        >
          <h2 className="mb-2 font-semibold">{block ? "এই নম্বরটি ব্লক করা" : "ব্লক"}</h2>
          {block ? (
            <p className="mb-3 text-sm">
              {block.reason ? `কারণ: ${block.reason} · ` : ""}
              {dateFmt.format(block.createdAt)}
              {block.createdBy?.name ? ` · ${block.createdBy.name}` : ""}
            </p>
          ) : null}
          <BlockPhone phone={phone} blocked={!!block} />
        </section>
      ) : null}

      <section className="bg-background rounded-xl border p-4">
        <h2 className="font-semibold">অর্ডার</h2>
        <ul className="mt-2 divide-y">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/admin/orders/${o.id}`} className="flex items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{o.orderNumber}</span>
                  <span className="text-muted-foreground text-xs">
                    {dateFmt.format(o.createdAt)}
                  </span>
                </span>
                <span className={cn("rounded-full px-2 py-0.5 text-xs", STATUS_STYLE[o.status])}>
                  {STATUS_LABEL[o.status]}
                </span>
                <span className="w-20 text-right font-medium">{formatBDT(o.total)}</span>
              </Link>
            </li>
          ))}
          {orders.length === 0 ? (
            <li className="text-muted-foreground py-2 text-sm">এখনো কোনো অর্ডার নেই।</li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}
