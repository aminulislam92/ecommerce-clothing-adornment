import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { Skeleton } from "@/components/ui/skeleton";
import { NotificationList, OffersToggle, PushOptIn } from "@/components/shop/notification-page";

export const metadata: Metadata = { title: "নোটিফিকেশন", robots: { index: false } };

export default function NotificationsPage() {
  return (
    <section className="mx-auto max-w-2xl px-4 py-8">
      <Link
        href="/account"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ChevronLeft className="size-4" /> আমার অ্যাকাউন্ট
      </Link>
      <h1 className="font-display mt-2 mb-5 text-2xl font-bold">নোটিফিকেশন</h1>
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
        <Body />
      </Suspense>
    </section>
  );
}

async function Body() {
  const user = await requireUser("/account/notifications");
  const [rows, u] = await Promise.all([
    prisma.customerNotification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.user.findUnique({ where: { id: user.id }, select: { offersOptOut: true } }),
  ]);
  return (
    <div className="grid gap-6">
      <NotificationList
        initial={rows.map((r) => ({
          id: r.id,
          kind: r.kind,
          title: r.title,
          body: r.body,
          href: r.href,
          read: !!r.readAt,
          at: r.createdAt.toISOString(),
        }))}
      />
      <section aria-labelledby="notif-settings" className="bg-background rounded-xl border p-4">
        <h2 id="notif-settings" className="font-semibold">
          নোটিফিকেশনের সেটিংস
        </h2>
        <div className="mt-3 grid gap-4">
          <PushOptIn />
          <OffersToggle initialOptOut={u?.offersOptOut ?? false} />
          <p className="text-muted-foreground text-sm">
            অর্ডারের খবর আর অ্যাকাউন্টের নিরাপত্তার নোটিফিকেশন সবসময় আসে।
          </p>
        </div>
      </section>
    </div>
  );
}
