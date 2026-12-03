import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { getCatalogOptions } from "@/lib/catalog-options";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { ProductForm, type ProductFormValues } from "@/components/admin/product-form";

export const metadata: Metadata = { title: "পণ্য এডিট" };

export default function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  return (
    <>
      <PageHeader title="পণ্য এডিট" />
      <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
        <EditProduct params={params} />
      </Suspense>
    </>
  );
}

async function EditProduct({ params }: { params: PageProps<"/admin/products/[id]">["params"] }) {
  await requirePermission("products:edit");
  const { id } = await params;
  const [product, options] = await Promise.all([
    prisma.product.findUnique({
      where: { id },
      include: {
        images: { orderBy: { position: "asc" } },
        variants: { orderBy: [{ color: "asc" }, { size: "asc" }] },
      },
    }),
    getCatalogOptions(),
  ]);
  if (!product) notFound();

  // Decimal ক্লায়েন্টে পাঠানো যায় না — স্ট্রিং বানানো হয়
  const initial: ProductFormValues = {
    name: product.name,
    nameBn: product.nameBn ?? "",
    slug: product.slug,
    description: product.description ?? "",
    specs: Array.isArray(product.specs) ? (product.specs as { label: string; value: string }[]) : [],
    basePrice: product.basePrice.toString(),
    salePrice: product.salePrice?.toString() ?? "",
    categoryId: product.categoryId,
    brandId: product.brandId ?? "",
    isActive: product.isActive,
    isFeatured: product.isFeatured,
    images: product.images.map((i) => ({ url: i.url, alt: i.alt ?? "" })),
    variants: product.variants.map((v) => ({
      id: v.id,
      size: v.size ?? "",
      color: v.color ?? "",
      sku: v.sku,
      price: v.price?.toString() ?? "",
      stock: String(v.stock),
    })),
  };

  return <ProductForm productId={product.id} initial={initial} {...options} />;
}
