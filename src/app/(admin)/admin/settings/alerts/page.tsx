import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requirePermission } from "@/lib/dal";
import { getIntegrations, isSmsReady } from "@/lib/integrations";
import { getAlertSettings } from "@/lib/alerts";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { SettingsTabs } from "@/components/admin/settings-tabs";
import { AlertSettingsForm } from "@/components/admin/alert-settings-form";

export const metadata: Metadata = { title: "নোটিফিকেশন সেটিংস" };

export default function AlertSettingsPage() {
  return (
    <>
      <PageHeader title="সেটিংস" description="কোন খবর মালিকের ফোনে SMS-এ যাবে, আর কখন জানাবে।" />
      <SettingsTabs active="alerts" />
      <Suspense fallback={<Skeleton className="h-[600px] max-w-2xl" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requirePermission("settings:manage");
  const [s, i] = await Promise.all([getAlertSettings(), getIntegrations()]);
  const ready = isSmsReady(i);
  return (
    <div className="grid gap-4">
      {!ready || !i.sms.ownerPhone ? (
        <p className="max-w-2xl rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          {!ready ? "SMS প্রোভাইডার সেট করা নেই" : "মালিকের মোবাইল নম্বর দেওয়া নেই"} — SMS যাবে না, শুধু
          ঘণ্টা আইকনে দেখাবে।{" "}
          <Link href="/admin/settings/integrations" className="font-medium underline">
            SMS সেটিংস
          </Link>
        </p>
      ) : (
        <p className="text-muted-foreground text-sm">
          SMS যাবে {i.sms.ownerPhone} নম্বরে।{" "}
          <Link href="/admin/settings/integrations" className="text-primary underline">
            নম্বর বদলান
          </Link>{" "}
          · নতুন অর্ডারের SMS সেখানেই চালু/বন্ধ।
        </p>
      )}
      <AlertSettingsForm initial={s} />
      <p className="text-muted-foreground max-w-2xl text-xs">
        স্টক, কুরিয়ারে আটকে থাকা, অসম্পূর্ণ অর্ডার, ক্রয় আর সাপ্লায়ারের বাকি দেখা হয় ক্রন চললে (প্রতি ১৫
        মিনিটে)। ক্রন বসানো না থাকলে মার্কেটিং সেটিংসে নিয়ম দেখুন।
      </p>
    </div>
  );
}
