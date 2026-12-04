import type { Metadata } from "next";
import { Suspense } from "react";
import { requirePermission } from "@/lib/dal";
import { getSite } from "@/lib/catalog";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { ManualOrderForm } from "@/components/admin/manual-order-form";

export const metadata: Metadata = { title: "নতুন অর্ডার" };

export default function NewOrderPage() {
  return (
    <>
      <PageHeader
        title="নতুন অর্ডার"
        description="ফেসবুক, মেসেঞ্জার বা ফোনে আসা অর্ডার এখানে তুলুন — স্টক নিজে থেকে কমবে।"
      />
      <Suspense fallback={<Skeleton className="h-[700px] w-full" />}>
        <Form />
      </Suspense>
    </>
  );
}

async function Form() {
  await requirePermission("orders:update");
  const site = await getSite();
  return (
    <ManualOrderForm
      rates={{
        deliveryInsideDhaka: site.deliveryInsideDhaka,
        deliverySubDhaka: site.deliverySubDhaka,
        deliveryOutsideDhaka: site.deliveryOutsideDhaka,
      }}
    />
  );
}
