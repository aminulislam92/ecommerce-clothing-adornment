import type { Metadata } from "next";
import { Suspense } from "react";
import { requirePermission } from "@/lib/dal";
import { imageSearchEnabled, pendingProducts, serverEngineStatus } from "@/lib/image-search";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { SettingsTabs } from "@/components/admin/settings-tabs";
import { ImageSearchPanel } from "@/components/admin/image-search-panel";

export const metadata: Metadata = { title: "ছবি দিয়ে খোঁজা" };

export default function ImageSearchSettingsPage() {
  return (
    <>
      <PageHeader
        title="সেটিংস"
        description="কাস্টমার ছবি তুলে বা গ্যালারি থেকে দিয়ে দেখতে-কাছাকাছি পণ্য খুঁজতে পারেন।"
      />
      <SettingsTabs active="image" />
      <Suspense fallback={<Skeleton className="h-80 max-w-2xl" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requirePermission("settings:manage");
  const [enabled, engine, p] = await Promise.all([
    imageSearchEnabled(),
    serverEngineStatus(),
    pendingProducts(0),
  ]);
  return (
    <ImageSearchPanel
      key={p.count}
      enabled={enabled}
      serverOk={engine.ok}
      serverError={engine.error}
      total={p.total}
      pending={p.count}
    />
  );
}
