import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { ROLE_LABEL } from "@/lib/user-security";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { AddUserForm } from "@/components/admin/user-forms";

export const metadata: Metadata = { title: "ইউজার" };

const FILTERS = [
  { value: "all", label: "সব" },
  { value: "customers", label: "কাস্টমার" },
  { value: "staff", label: "স্টাফ" },
  { value: "blocked", label: "বন্ধ" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];
const PAGE = 30;

export default function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Users searchParams={searchParams} />
    </Suspense>
  );
}

const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});

async function Users({
  searchParams,
}: {
  searchParams: PageProps<"/admin/users">["searchParams"];
}) {
  const me = await requirePermission("users:view");
  const sp = await searchParams;
  const f: Filter = FILTERS.some((x) => x.value === sp.f) ? (sp.f as Filter) : "all";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const where: Prisma.UserWhereInput = {
    ...(f === "customers" ? { role: "CUSTOMER" } : {}),
    ...(f === "staff" ? { role: { in: ["STAFF", "MANAGER", "ADMIN"] } } : {}),
    ...(f === "blocked" ? { isBlocked: true } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { phone: { contains: q.replace(/\D/g, "") || q } },
            { email: { contains: q.toLowerCase() } },
          ],
        }
      : {}),
  };
  const [users, total, counts] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ isBlocked: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE,
      take: PAGE,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        role: true,
        isBlocked: true,
        anonymizedAt: true,
        lastLoginAt: true,
        _count: { select: { orders: true } },
      },
    }),
    prisma.user.count({ where }),
    prisma.user.groupBy({ by: ["role"], _count: true }),
  ]);
  const staffCount = counts.filter((c) => c.role !== "CUSTOMER").reduce((s, c) => s + c._count, 0);
  const href = (p: Record<string, string>) =>
    `/admin/users?${new URLSearchParams({ f, ...(q ? { q } : {}), ...p }).toString()}`;
  const pages = Math.max(1, Math.ceil(total / PAGE));

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">ইউজার</h1>
          <p className="text-muted-foreground text-sm">
            যাদের অ্যাকাউন্ট আছে — কাস্টমার ও স্টাফ। লগইন ছাড়া অর্ডারকারীরা “কাস্টমার” পেজে।
          </p>
        </div>
        {can(me.role, "users:manage") ? (
          <AddUserForm defaultRole={f === "customers" ? "CUSTOMER" : "STAFF"} />
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((x) => (
          <Link
            key={x.value}
            href={href({ f: x.value })}
            aria-current={f === x.value ? "true" : undefined}
            className={cn(
              "h-8 rounded-full border px-3 text-sm leading-8",
              f === x.value && "bg-primary text-primary-foreground border-primary",
            )}
          >
            {x.label}
            {x.value === "staff" ? ` (${staffCount})` : ""}
          </Link>
        ))}
        <form action="/admin/users" className="ml-auto flex w-full gap-2 sm:w-auto">
          <input type="hidden" name="f" value={f} />
          <input
            name="q"
            defaultValue={q}
            placeholder="নাম, মোবাইল বা ইমেইল"
            aria-label="ইউজার খুঁজুন"
            className="border-input h-9 min-w-0 flex-1 rounded-lg border bg-transparent px-3 text-sm sm:w-56"
          />
          <button className="h-9 rounded-lg border px-3 text-sm">খুঁজুন</button>
        </form>
      </div>

      {users.length === 0 ? (
        <p className="bg-background text-muted-foreground rounded-xl border p-6 text-center text-sm">
          কোনো ইউজার পাওয়া যায়নি।
        </p>
      ) : (
        <ul className="bg-background divide-y rounded-xl border">
          {users.map((u) => (
            <li key={u.id}>
              <Link
                href={`/admin/users/${u.id}`}
                className={cn(
                  "hover:bg-muted/40 flex flex-wrap items-center gap-x-4 gap-y-1 p-4",
                  u.isBlocked && "text-muted-foreground",
                )}
              >
                <span className="min-w-0 flex-1 basis-56">
                  <span className="font-medium">
                    {u.name ?? "নাম নেই"}
                    {u.id === me.id ? <span className="text-muted-foreground"> (আপনি)</span> : null}
                  </span>
                  <span className="text-muted-foreground block text-sm">
                    {[u.phone, u.email].filter(Boolean).join(" · ") || "—"}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 font-medium",
                      u.role === "CUSTOMER" ? "bg-muted" : "bg-sky-100 text-sky-900",
                    )}
                  >
                    {ROLE_LABEL[u.role]}
                  </span>
                  {u.anonymizedAt ? (
                    <span className="rounded-full bg-zinc-200 px-2 py-0.5">তথ্য মোছা</span>
                  ) : u.isBlocked ? (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-900">বন্ধ</span>
                  ) : null}
                  <span className="text-muted-foreground">
                    অর্ডার {String(u._count.orders)} · শেষ লগইন{" "}
                    {u.lastLoginAt ? dateFmt.format(u.lastLoginAt) : "—"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="পাতা">
          {page > 1 ? (
            <Link href={href({ page: String(page - 1) })} className="rounded-lg border px-3 py-1.5">
              আগের
            </Link>
          ) : null}
          <span>
            {String(page)} / {String(pages)}
          </span>
          {page < pages ? (
            <Link href={href({ page: String(page + 1) })} className="rounded-lg border px-3 py-1.5">
              পরের
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
