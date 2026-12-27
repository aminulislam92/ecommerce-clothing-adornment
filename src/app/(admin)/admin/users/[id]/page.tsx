import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { can, isStaff, PERMISSION_LABEL, permissionsFor } from "@/lib/permissions";
import { formatBDT } from "@/lib/format";
import { getIntegrations, isSmsReady } from "@/lib/integrations";
import { STATUS_LABEL } from "@/lib/order-status";
import { AUDIT_LABEL, isLastActiveAdmin, ROLE_LABEL } from "@/lib/user-security";
import { cn } from "@/lib/utils";
import { peekRateLimit } from "@/lib/rate-limit";
import { Skeleton } from "@/components/ui/skeleton";
import { RoleSelect, UserActions, UserInfoForm } from "@/components/admin/user-forms";

export const metadata: Metadata = { title: "ইউজার" };

export default function UserPage({ params }: PageProps<"/admin/users/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <User params={params} />
    </Suspense>
  );
}

const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});
const fmt = (d: Date | null) => (d ? dateFmt.format(d) : "—");

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-background grid gap-3 rounded-xl border p-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

async function User({ params }: { params: PageProps<"/admin/users/[id]">["params"] }) {
  const me = await requirePermission("users:view");
  const { id } = await params;
  const u = await prisma.user.findUnique({
    where: { id },
    include: {
      _count: { select: { orders: true, addresses: true, wishlist: true, createdOrders: true } },
      orders: {
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { id: true, orderNumber: true, status: true, total: true, createdAt: true },
      },
      auditAbout: {
        orderBy: { createdAt: "desc" },
        take: 30,
        include: { actor: { select: { name: true } } },
      },
    },
  });
  if (!u) notFound();
  const self = u.id === me.id;
  const admin = can(me.role, "users:manage");
  const editable = !self && !u.anonymizedAt && (admin || u.role === "CUSTOMER");
  const smsReady = isSmsReady(await getIntegrations());
  const lastAdmin = u.role === "ADMIN" && (await isLastActiveAdmin(prisma, u.id));
  // লগইনের ভুল চেষ্টা (সার্ভারের মেমরিতে, ১৫ মিনিট) — সফল লগইনে শূন্য হয়
  const failedLogins = Math.max(
    u.phone ? peekRateLimit(`login:${u.phone}`) : 0,
    u.email ? peekRateLimit(`login:${u.email}`) : 0,
  );

  return (
    <div className="grid max-w-4xl gap-4">
      <Link
        href="/admin/users"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ChevronLeft className="size-4" /> সব ইউজার
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{u.name ?? "নাম নেই"}</h1>
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 text-xs font-medium",
            u.role === "CUSTOMER" ? "bg-muted" : "bg-sky-100 text-sky-900",
          )}
        >
          {ROLE_LABEL[u.role]}
        </span>
        {u.anonymizedAt ? (
          <span className="rounded-full bg-zinc-200 px-2.5 py-0.5 text-xs">তথ্য মোছা</span>
        ) : u.isBlocked ? (
          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs text-rose-900">
            লগইন বন্ধ
          </span>
        ) : (
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs text-emerald-900">
            সক্রিয়
          </span>
        )}
      </div>

      <dl className="bg-background grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border p-4 text-sm sm:grid-cols-4">
        {(
          [
            ["যোগ হয়েছেন", fmt(u.createdAt)],
            ["শেষ লগইন", fmt(u.lastLoginAt)],
            ["পাসওয়ার্ড বদল", fmt(u.passwordChangedAt)],
            ["অর্ডার", String(u._count.orders)],
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>

      {failedLogins >= 3 ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          গত ১৫ মিনিটে {String(failedLogins)} বার লগইনের চেষ্টা সফল হয়নি
          {failedLogins >= 5 ? " — লগইন সাময়িকভাবে আটকে আছে" : ""}। ইউজার নিজে না হলে পাসওয়ার্ড রিসেট
          করুন।
        </p>
      ) : null}

      {self ? (
        <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
          এটা আপনার নিজের অ্যাকাউন্ট —{" "}
          <Link href="/admin/profile" className="font-medium underline">
            আমার প্রোফাইল
          </Link>{" "}
          থেকে বদলান। নিজের রোল বা লগইন নিজে বদলানো যায় না।
        </p>
      ) : null}

      {editable ? (
        <Section title="তথ্য">
          <UserInfoForm
            id={u.id}
            initial={{ name: u.name ?? "", phone: u.phone ?? "", email: u.email ?? "" }}
            canEditLogin={admin}
          />
        </Section>
      ) : null}

      {editable ? (
        <Section title="নিয়ন্ত্রণ">
          {admin ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span>রোল:</span>
              {lastAdmin ? (
                <span className="text-muted-foreground">
                  {ROLE_LABEL[u.role]} — শেষ সক্রিয় অ্যাডমিন, বদলানো যাবে না
                </span>
              ) : (
                <RoleSelect id={u.id} role={u.role} />
              )}
            </div>
          ) : null}
          {lastAdmin ? null : (
            <UserActions
              id={u.id}
              phone={u.phone ?? ""}
              blocked={u.isBlocked}
              canManage={admin}
              canAnonymize={admin && !isStaff(u.role)}
              smsReady={smsReady}
            />
          )}
          <p className="text-muted-foreground text-xs">
            “লগইন বন্ধ” শুধু অ্যাকাউন্টে ঢোকা আটকায়। নম্বর থেকে অর্ডার আটকাতে “কাস্টমার” পেজে নম্বর ব্লক করুন।
          </p>
        </Section>
      ) : null}

      {u.role === "CUSTOMER" ? (
        <Section title="কেনাকাটা">
          <p className="text-muted-foreground text-sm">
            সেভ করা ঠিকানা {String(u._count.addresses)}টি · পছন্দের তালিকায়{" "}
            {String(u._count.wishlist)}টি পণ্য
            {u.phone && can(me.role, "customers:view") ? (
              <>
                {" · "}
                <Link href={`/admin/customers/${u.phone}`} className="text-primary underline">
                  কাস্টমার পেজ
                </Link>
              </>
            ) : null}
          </p>
          {u.orders.length ? (
            <ul className="divide-y text-sm">
              {u.orders.map((o) => (
                <li key={o.id}>
                  <Link
                    href={`/admin/orders/${o.id}`}
                    className="hover:bg-muted/40 flex items-center justify-between gap-3 py-2"
                  >
                    <span>
                      <span className="font-medium">{o.orderNumber}</span>
                      <span className="text-muted-foreground block text-xs">
                        {fmt(o.createdAt)}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-medium">{formatBDT(o.total)}</span>
                      <span className="text-muted-foreground text-xs">
                        {STATUS_LABEL[o.status]}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">এই অ্যাকাউন্ট থেকে কোনো অর্ডার হয়নি।</p>
          )}
        </Section>
      ) : (
        <Section title="কাজের অনুমতি">
          <p className="text-muted-foreground text-sm">
            হাতে তোলা অর্ডার {String(u._count.createdOrders)}টি। {ROLE_LABEL[u.role]} যা করতে পারেন:
          </p>
          <ul className="flex flex-wrap gap-2 text-xs">
            {permissionsFor(u.role).map((p) => (
              <li key={p} className="bg-muted rounded-full px-2.5 py-1">
                {PERMISSION_LABEL[p]}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="ইতিহাস">
        {u.auditAbout.length ? (
          <ol className="divide-y text-sm">
            {u.auditAbout.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <span className="font-medium">{AUDIT_LABEL[a.action] ?? a.action}</span>
                  {a.detail ? <span className="text-muted-foreground"> · {a.detail}</span> : null}
                </span>
                <span className="text-muted-foreground text-xs">
                  {a.actorId === u.id ? "নিজে" : (a.actor?.name ?? "সিস্টেম")} · {fmt(a.createdAt)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-muted-foreground text-sm">এখনো কোনো পরিবর্তন হয়নি।</p>
        )}
      </Section>
    </div>
  );
}
