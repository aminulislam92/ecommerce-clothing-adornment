import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Ban, Phone } from "lucide-react";
import { requirePermission } from "@/lib/dal";
import { formatBDT } from "@/lib/format";
import { getPage, getParam, PAGE_SIZE } from "@/lib/admin-query";
import { isRisky, listCustomers, type CustomerFilter } from "@/lib/customers";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { SearchForm } from "@/components/admin/search-form";
import { Pager } from "@/components/admin/pager";

export const metadata: Metadata = { title: "কাস্টমার" };

const FILTERS: { key: CustomerFilter; label: string }[] = [
  { key: "all", label: "সব" },
  { key: "repeat", label: "নিয়মিত (২+ ডেলিভারি)" },
  { key: "risky", label: "ঝুঁকিপূর্ণ" },
  { key: "blocked", label: "ব্লক করা" },
];

const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});

export default function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Customers searchParams={searchParams} />
    </Suspense>
  );
}

async function Customers({
  searchParams,
}: {
  searchParams: PageProps<"/admin/customers">["searchParams"];
}) {
  await requirePermission("customers:view");
  const sp = await searchParams;
  const q = getParam(sp, "q");
  const f = getParam(sp, "filter");
  const filter = (FILTERS.some((x) => x.key === f) ? f : "all") as CustomerFilter;
  const page = getPage(sp);
  const { total, customers } = await listCustomers({ q, filter, page, pageSize: PAGE_SIZE });
  const href = (key: CustomerFilter) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (key !== "all") p.set("filter", key);
    return `/admin/customers${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="কাস্টমার"
        description="ফোন নম্বর ধরে প্রতিটি কাস্টমারের অর্ডার, ডেলিভারি আর বাতিলের হিসাব।"
      />
      <SearchForm placeholder="ফোন বা নাম" defaultValue={q}>
        {filter !== "all" ? <input type="hidden" name="filter" value={filter} /> : null}
      </SearchForm>
      <nav aria-label="কাস্টমার ফিল্টার" className="-mx-4 mb-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          {FILTERS.map((x) => (
            <li key={x.key}>
              <Link
                href={href(x.key)}
                aria-current={filter === x.key ? "page" : undefined}
                className={cn(
                  "block rounded-full border px-3 py-1.5 text-sm whitespace-nowrap",
                  filter === x.key
                    ? "bg-primary text-primary-foreground border-transparent"
                    : "bg-background",
                )}
              >
                {x.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {customers.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
          {q || filter !== "all"
            ? "এই খোঁজে কোনো কাস্টমার নেই।"
            : "প্রথম অর্ডার এলে কাস্টমাররা এখানে দেখাবেন।"}
        </p>
      ) : (
        <ul className="grid gap-2">
          {customers.map((c) => (
            <li
              key={c.phone}
              className="bg-background hover:border-foreground/30 relative flex items-start gap-3 rounded-xl border p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/admin/customers/${c.phone}`}
                    className="font-semibold after:absolute after:inset-0"
                  >
                    {c.name}
                  </Link>
                  {c.blocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs text-rose-900">
                      <Ban className="size-3" /> ব্লক
                    </span>
                  ) : isRisky(c) ? (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                      ঝুঁকিপূর্ণ
                    </span>
                  ) : c.delivered >= 2 ? (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-900">
                      নিয়মিত
                    </span>
                  ) : null}
                </p>
                <p className="text-muted-foreground mt-0.5 text-sm">{c.phone}</p>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  {c.orders}টি অর্ডার · {c.delivered}টি ডেলিভারড
                  {c.failed ? ` · ${c.failed}টি বাতিল/ফেরত` : ""} · শেষ{" "}
                  {dateFmt.format(c.lastOrderAt)}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className="text-sm font-semibold">{formatBDT(c.spent)}</span>
                <a
                  href={`tel:${c.phone}`}
                  aria-label={`${c.name}-কে ফোন করুন`}
                  className="relative z-10 grid size-9 place-items-center rounded-full border"
                >
                  <Phone className="size-4" />
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        searchParams={{ ...(q ? { q } : {}), ...(filter !== "all" ? { filter } : {}) }}
      />
    </>
  );
}
