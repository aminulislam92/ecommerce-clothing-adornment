import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/dal";
import { isStaff } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LogoutButton } from "@/components/auth/logout-button";

export const metadata: Metadata = { title: "আমার অ্যাকাউন্ট" };

export default function AccountPage() {
  return (
    <section className="container mx-auto max-w-2xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold">আমার অ্যাকাউন্ট</h1>
      {/* সেশন পড়া রিকোয়েস্ট-নির্ভর, তাই Suspense-এর ভেতরে স্ট্রিম হয় */}
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        <AccountDetails />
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
        <p className="text-sm text-muted-foreground">অর্ডার হিস্টোরি ও ঠিকানা বই ফেজ ৩-এ যোগ হবে।</p>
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
