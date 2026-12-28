import type { Metadata } from "next";
import { Suspense } from "react";
import { requirePermission } from "@/lib/dal";
import { getSite } from "@/lib/catalog";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { SettingsForm } from "@/components/admin/settings-form";
import { SettingsTabs } from "@/components/admin/settings-tabs";

export const metadata: Metadata = { title: "সেটিংস" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        title="সেটিংস"
        description="দোকানের নাম, লোগো, রং, যোগাযোগ আর ডেলিভারি চার্জ — কোড ছাড়াই বদলান।"
      />
      <SettingsTabs active="shop" />
      <Suspense fallback={<Skeleton className="h-[700px] max-w-2xl" />}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  await requirePermission("settings:manage");
  const site = await getSite();
  return (
    <SettingsForm
      initial={{
        name: site.name,
        logo: site.logo ?? "",
        favicon: site.favicon ?? "",
        banner: site.banner ?? "",
        bannerMobile: site.bannerMobile ?? "",
        bannerLink: site.bannerLink ?? "",
        phone: site.phone ?? "",
        whatsapp: site.whatsapp ?? "",
        messenger: site.messenger ?? "",
        address: site.address ?? "",
        primaryColor: site.primaryColor,
        productZoom: site.productZoom,
        insideDhaka: site.deliveryInsideDhaka,
        subDhaka: site.deliverySubDhaka,
        outsideDhaka: site.deliveryOutsideDhaka,
      }}
    />
  );
}
