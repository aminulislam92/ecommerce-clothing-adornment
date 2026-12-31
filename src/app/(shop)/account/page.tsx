import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Bell, Heart, MapPin, UserRound } from "lucide-react";
import { requireUser } from "@/lib/dal";
import { isStaff } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { formatBDT } from "@/lib/format";
import { CUSTOMER_STATUS } from "@/lib/order-view";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LogoutButton } from "@/components/auth/logout-button";

export const metadata: Metadata = { title: "আমার অ্যাকাউন্ট", robots: { index: false } };

export default function AccountPage() {
  return (
    <section className="container mx-auto max-w-2xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold">আমার অ্যাকাউন্ট</h1>
      {/* সেশন পড়া রিকোয়েস্ট-নির্ভর, তাই Suspense-এর ভেতরে স্ট্রিম হয় */}
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        <AccountDetails />
      </Suspense>
      <Suspense fallback={<Skeleton className="mt-8 h-40 w-full" />}>
        <OrderHistory />
      </Suspense>
    </section>
  );
}

async function AccountDetails() {
  const user = await requireUser("/account");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{user.name ?? "কাস্টমার"}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <dl className="grid grid-cols-[120px_1fr] gap-2 text-sm">
          <dt className="text-muted-foreground">মোবাইল</dt>
          <dd>{user.phone ?? "—"}</dd>
          <dt className="text-muted-foreground">ইমেইল</dt>
          <dd>{user.email ?? "—"}</dd>
        </dl>
        <nav className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="অ্যাকাউন্ট">
          <Link
            href="/account/profile"
            className="hover:border-foreground/30 flex items-center gap-2 rounded-xl border p-3 text-sm font-medium"
          >
            <UserRound className="text-brand size-4" /> প্রোফাইল ও পাসওয়ার্ড
          </Link>
          <Link
            href="/account/wishlist"
            className="hover:border-foreground/30 flex items-center gap-2 rounded-xl border p-3 text-sm font-medium"
          >
            <Heart className="text-brand size-4" /> পছন্দের তালিকা
          </Link>
          <Link
            href="/account/addresses"
            className="hover:border-foreground/30 flex items-center gap-2 rounded-xl border p-3 text-sm font-medium"
          >
            <MapPin className="text-brand size-4" /> আমার ঠিকানা
          </Link>
          <Link
            href="/account/notifications"
            className="hover:border-foreground/30 flex items-center gap-2 rounded-xl border p-3 text-sm font-medium"
          >
            <Bell className="text-brand size-4" /> নোটিফিকেশন
          </Link>
        </nav>
        <div className="flex gap-2">
          {isStaff(user.role) ? (
            <Button size="sm" nativeButton={false} render={<Link href="/admin" />}>
              অ্যাডমিন প্যানেল
            </Button>
          ) : null}
          <LogoutButton />
        </div>
      </CardContent>
    </Card>
  );
}

const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});

async function OrderHistory() {
  const user = await requireUser("/account");
  const orders = await prisma.order.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: {
      orderNumber: true,
      status: true,
      total: true,
      createdAt: true,
      _count: { select: { items: true } },
    },
  });

  return (
    <section className="mt-8">
      <h2 className="font-display text-xl font-bold">আমার অর্ডার</h2>
      {orders.length === 0 ? (
        <p className="text-muted-foreground mt-3 rounded-xl border border-dashed p-6 text-center text-sm">
          এই অ্যাকাউন্ট থেকে এখনো কোনো অর্ডার হয়নি। লগইন ছাড়া করা অর্ডার{" "}
          <Link
            href="/track-order"
            className="text-brand font-medium underline-offset-4 hover:underline"
          >
            অর্ডার ট্র্যাক
          </Link>{" "}
          পেজে দেখা যাবে।
        </p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {orders.map((o) => (
            <li key={o.orderNumber}>
              <Link
                href={`/account/orders/${o.orderNumber}`}
                className="bg-background hover:border-foreground/30 flex items-center justify-between gap-3 rounded-xl border p-3"
              >
                <span>
                  <span className="block font-medium">{o.orderNumber}</span>
                  <span className="text-muted-foreground text-xs">
                    {dateFmt.format(o.createdAt)} · {o._count.items}টি পণ্য
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold">{formatBDT(o.total)}</span>
                  <span className="text-muted-foreground text-xs">
                    {CUSTOMER_STATUS[o.status].label}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
