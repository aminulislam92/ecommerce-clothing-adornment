import type { Metadata } from "next";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { AddStaffForm, StaffRowActions } from "@/components/admin/staff-forms";
import { ROLE_OPTIONS } from "@/lib/staff";

export const metadata: Metadata = { title: "স্টাফ" };

export default function StaffPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <StaffList />
    </Suspense>
  );
}

const ROLE_LABEL = Object.fromEntries(ROLE_OPTIONS.map((r) => [r.value, r.label]));

async function StaffList() {
  const me = await requirePermission("staff:manage");
  const [staff, counts] = await Promise.all([
    prisma.user.findMany({
      where: { role: { in: ["STAFF", "MANAGER", "ADMIN"] } },
      orderBy: [{ isBlocked: "asc" }, { role: "desc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        role: true,
        isBlocked: true,
      },
    }),
    prisma.order.groupBy({
      by: ["createdById"],
      where: { createdById: { not: null } },
      _count: true,
    }),
  ]);
  const created = new Map(counts.map((c) => [c.createdById, c._count]));

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">স্টাফ</h1>
          <p className="text-muted-foreground text-sm">
            কে কী করতে পারবে ঠিক করুন। বন্ধ করলে সাথে সাথে লগআউট হয়ে যাবে।
          </p>
        </div>
        <AddStaffForm />
      </div>

      <ul className="bg-background divide-y rounded-xl border">
        {staff.map((s) => (
          <li
            key={s.id}
            className={cn(
              "flex flex-wrap items-center gap-3 p-4",
              s.isBlocked && "bg-muted/50 text-muted-foreground",
            )}
          >
            <div className="w-full min-w-0 sm:w-auto sm:flex-1">
              <p className="font-medium">
                {s.name ?? "নাম নেই"}
                {s.id === me.id ? <span className="text-muted-foreground"> (আপনি)</span> : null}
                {s.isBlocked ? (
                  <span className="ml-2 rounded-full bg-zinc-200 px-2 py-0.5 text-xs">বন্ধ</span>
                ) : null}
              </p>
              <p className="text-muted-foreground text-sm">
                {[s.phone, s.email].filter(Boolean).join(" · ")} · তোলা অর্ডার{" "}
                {String(created.get(s.id) ?? 0)}টি
              </p>
            </div>
            {s.id === me.id ? (
              <span className="text-sm">{ROLE_LABEL[s.role]}</span>
            ) : (
              <StaffRowActions id={s.id} role={s.role} active={!s.isBlocked} />
            )}
          </li>
        ))}
      </ul>

      <section className="bg-background rounded-xl border p-4 text-sm">
        <h2 className="mb-2 font-semibold">কোন রোল কী পারে</h2>
        <ul className="grid gap-1">
          {ROLE_OPTIONS.map((r) => (
            <li key={r.value}>
              <span className="font-medium">{r.label}:</span> {r.hint}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
