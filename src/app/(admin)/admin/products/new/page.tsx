import type { Metadata } from "next";
import { Suspense } from "react";
import { requirePermission } from "@/lib/dal";
import { getAttributeOptions, getCatalogOptions } from "@/lib/catalog-options";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { ProductForm } from "@/components/admin/product-form";

export const metadata: Metadata = { title: "নতুন পণ্য" };

export default function NewProductPage() {
  return (
    <>
      <PageHeader title="নতুন পণ্য" />
      <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
        <NewProduct />
      </Suspense>
    </>
  );
}

async function NewProduct() {
  await requirePermission("products:edit");
  const [{ categories, brands }, attributes] = await Promise.all([
    getCatalogOptions(),
    getAttributeOptions(),
  ]);
  if (categories.length === 0) {
    return <p className="text-muted-foreground">আগে অন্তত একটি ক্যাটাগরি তৈরি করুন।</p>;
  }
  return <ProductForm categories={categories} brands={brands} attributes={attributes} />;
}
