import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, MessageCircle, Phone, Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { formatBDT } from "@/lib/format";
import { getSite } from "@/lib/catalog";
import { findDistrict } from "@/data/bd-districts";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { deleteIncomplete } from "@/actions/admin/incomplete";

export const metadata: Metadata = { title: "অসম্পূর্ণ অর্ডার" };

export default function IncompletePage() {
  return (
    <>
      <Link
        href="/admin/orders"
        className="text-muted-foreground mb-2 inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> সব অর্ডার
      </Link>
      <PageHeader
        title="অসম্পূর্ণ অর্ডার"
        description="চেকআউটে ফোন নম্বর দিয়েছেন কিন্তু অর্ডার শেষ করেননি। ফোন করে জিজ্ঞেস করলে অনেকেই অর্ডার দেন।"
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <List />
      </Suspense>
    </>
  );
}

type DraftItem = { title: string; variantInfo: string | null; quantity: number; price: number };
const timeFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});

/** ৫ মিনিটের পুরনো — এখনো টাইপ করছেন এমন কাস্টমারকে বাদ রাখতে */
function draftWindow() {
  const now = Date.now();
  return { settled: new Date(now - 5 * 60 * 1000), expired: new Date(now - 30 * 24 * 3600 * 1000) };
}

async function List() {
  const user = await requirePermission("orders:view");
  const { settled, expired } = draftWindow();
  // ৩০ দিনের পুরনো খসড়া আর রাখা হয় না
  await prisma.incompleteCheckout.deleteMany({ where: { updatedAt: { lt: expired } } });
  const [drafts, site] = await Promise.all([
    prisma.incompleteCheckout.findMany({
      where: { updatedAt: { lt: settled } },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
    getSite(),
  ]);
  const canUpdate = can(user.role, "orders:update");

  if (drafts.length === 0)
    return (
      <p className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
        এখন কোনো অসম্পূর্ণ অর্ডার নেই।
      </p>
    );

  return (
    <ul className="grid gap-2">
      {drafts.map((d) => {
        const items = d.items as DraftItem[];
        const place = [d.area, d.district ? findDistrict(d.district)?.nameBn : null]
          .filter(Boolean)
          .join(", ");
        const msg = `আসসালামু আলাইকুম${d.name ? ` ${d.name}` : ""}, ${site.name} থেকে বলছি। আপনি ${items[0]?.title ?? "পণ্য"} অর্ডার করতে চেয়েছিলেন — কোনো সমস্যা হয়েছে? আমরা অর্ডারটি নিয়ে নিতে পারি।`;
        return (
          <li key={d.id} className="bg-background grid gap-3 rounded-xl border p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{d.name || "নাম দেননি"}</p>
                <p className="text-muted-foreground text-sm">
                  {d.phone}
                  {place ? ` · ${place}` : ""}
                </p>
                <p className="text-muted-foreground text-xs">{timeFmt.format(d.updatedAt)}</p>
              </div>
              <span className="font-semibold">{formatBDT(d.subtotal)}</span>
            </div>
            <ul className="bg-shelf grid gap-0.5 rounded-lg p-2 text-sm">
              {items.map((i, n) => (
                <li key={n}>
                  {i.title}
                  {i.variantInfo ? (
                    <span className="text-muted-foreground"> · {i.variantInfo}</span>
                  ) : null}{" "}
                  × {i.quantity}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <a
                href={`tel:${d.phone}`}
                className="bg-primary text-primary-foreground inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium"
              >
                <Phone className="size-4" /> ফোন
              </a>
              <a
                href={`https://wa.me/88${d.phone}?text=${encodeURIComponent(msg)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium"
              >
                <MessageCircle className="size-4" /> WhatsApp
              </a>
              {canUpdate ? (
                <>
                  <Link
                    href={`/admin/orders/new?from=${d.id}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium"
                  >
                    <Plus className="size-4" /> অর্ডার তুলুন
                  </Link>
                  <span className="ml-auto">
                    <ConfirmDelete
                      title="তালিকা থেকে সরাবেন?"
                      description="কাস্টমার অর্ডার নেবেন না জানালে সরিয়ে দিন।"
                      action={deleteIncomplete.bind(null, d.id)}
                    />
                  </span>
                </>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
