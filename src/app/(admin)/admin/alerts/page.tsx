import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { ALERT_KIND_LABEL, ALERT_PERMISSION, alertWhere } from "@/lib/alerts";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import type { AlertKind } from "@/generated/prisma/enums";

export const metadata: Metadata = { title: "নোটিফিকেশন" };
type SP = Record<string, string | string[] | undefined>;
const timeFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});

export default function AlertsPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <>
      <PageHeader title="নোটিফিকেশন" description="নতুন অর্ডার, পেমেন্ট, স্টক, ফেরত — যা যা ঘটেছে।" />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <List searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function List({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff();
  const sp = await searchParams;
  const kinds = (Object.keys(ALERT_KIND_LABEL) as AlertKind[]).filter((k) =>
    can(user.role, ALERT_PERMISSION[k]),
  );
  const kind = kinds.find((k) => k === sp.kind);
  const u = await prisma.user.findUnique({
    where: { id: user.id },
    select: { alertsReadAt: true },
  });
  const rows = await prisma.adminAlert.findMany({
    where: { ...alertWhere(user.role), ...(kind ? { kind } : {}) },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  await prisma.user.update({ where: { id: user.id }, data: { alertsReadAt: new Date() } });
  return (
    <div className="grid gap-4">
      <nav className="flex flex-wrap gap-2" aria-label="ধরন">
        {[undefined, ...kinds].map((k) => (
          <Link
            key={k ?? "all"}
            href={k ? `/admin/alerts?kind=${k}` : "/admin/alerts"}
            aria-current={kind === k ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              kind === k
                ? "bg-primary text-primary-foreground border-transparent"
                : "bg-background",
            )}
          >
            {k ? ALERT_KIND_LABEL[k] : "সব"}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
          এখনো কোনো নোটিফিকেশন নেই।
        </p>
      ) : (
        <ul className="bg-background divide-y rounded-xl border">
          {rows.map((a) => {
            const unread = !u?.alertsReadAt || a.createdAt > u.alertsReadAt;
            const inner = (
              <>
                <p className="text-muted-foreground text-xs">
                  {ALERT_KIND_LABEL[a.kind]} · {timeFmt.format(a.createdAt)}
                </p>
                <p className={cn("text-sm", unread && "font-medium")}>{a.title}</p>
                {a.body ? <p className="text-muted-foreground text-xs">{a.body}</p> : null}
              </>
            );
            return (
              <li key={a.id} className={cn(unread && "bg-primary/5")}>
                {a.href ? (
                  <Link href={a.href} className="hover:bg-muted block px-4 py-3">
                    {inner}
                  </Link>
                ) : (
                  <div className="px-4 py-3">{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
