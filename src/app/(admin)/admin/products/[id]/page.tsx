import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { getAttributeOptions, getCatalogOptions } from "@/lib/catalog-options";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { ProductForm, type ProductFormValues } from "@/components/admin/product-form";
import { StockHistory } from "@/components/admin/stock-history";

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
  const [product, options, attributes] = await Promise.all([
    prisma.product.findUnique({
      where: { id },
      include: {
        images: { orderBy: { position: "asc" } },
        attributes: { orderBy: { position: "asc" } },
        variants: {
          orderBy: [{ position: "asc" }, { sku: "asc" }],
          include: { options: { select: { attributeId: true, valueId: true } } },
        },
      },
    }),
    getCatalogOptions(),
    getAttributeOptions(),
  ]);
  if (!product) notFound();

  // Decimal ক্লায়েন্টে পাঠানো যায় না — স্ট্রিং বানানো হয়
  const initial: ProductFormValues = {
    name: product.name,
    nameBn: product.nameBn ?? "",
    slug: product.slug,
    description: product.description ?? "",
    specs: Array.isArray(product.specs)
      ? (product.specs as { label: string; value: string }[])
      : [],
    basePrice: product.basePrice.toString(),
    salePrice: product.salePrice?.toString() ?? "",
    categoryId: product.categoryId,
    brandId: product.brandId ?? "",
    isActive: product.isActive,
    isFeatured: product.isFeatured,
    images: product.images.map((i) => ({ url: i.url, alt: i.alt ?? "" })),
    type: product.type,
    // প্রতিটি অ্যাট্রিবিউটে এই পণ্যে ব্যবহৃত মানগুলো (অ্যাট্রিবিউটের মানের ক্রমে)
    attributes: product.attributes.map((pa) => {
      const used = new Set(
        product.variants.flatMap((v) =>
          v.options.filter((o) => o.attributeId === pa.attributeId).map((o) => o.valueId),
        ),
      );
      const all = attributes.find((a) => a.id === pa.attributeId)?.values ?? [];
      return {
        attributeId: pa.attributeId,
        valueIds: all.filter((x) => used.has(x.id)).map((x) => x.id),
      };
    }),
    variants: product.variants.map((v) => ({
      id: v.id,
      options: Object.fromEntries(v.options.map((o) => [o.attributeId, o.valueId])),
      sku: v.sku,
      price: v.price?.toString() ?? "",
      salePrice: v.salePrice?.toString() ?? "",
      costPrice: v.costPrice?.toString() ?? "",
      barcode: v.barcode ?? "",
      stock: String(v.stock),
      lowStockAt: v.lowStockAt?.toString() ?? "",
      weight: v.weight?.toString() ?? "",
      image: v.image ?? "",
      isActive: v.isActive,
    })),
  };

  return (
    <div className="grid gap-6">
      {product.flashSaleId ? (
        <p
          role="note"
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          এই পণ্যে এখন ফ্ল্যাশ সেল চলছে — সেল দামের ঘরে সেলের দাম দেখাচ্ছে। সেল শেষ বা বাতিল হলে সেল দাম
          আগের অবস্থায় ফিরবে, তাই সেল দাম বদলাতে চাইলে সেল শেষ হওয়ার পরে বদলান।
        </p>
      ) : null}
      <ProductForm productId={product.id} initial={initial} attributes={attributes} {...options} />
      <Suspense fallback={<Skeleton className="h-48 w-full" />}>
        <StockHistory productId={product.id} />
      </Suspense>
    </div>
  );
}
