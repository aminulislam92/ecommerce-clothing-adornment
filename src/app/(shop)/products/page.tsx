import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { parseFilters } from "@/lib/catalog-params";
import { ListingSkeleton, ProductListing } from "@/components/shop/product-listing";

export const metadata: Metadata = { title: "সব পণ্য" };

export default function ProductsPage({ searchParams }: PageProps<"/products">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <Listing searchParams={searchParams} />
    </Suspense>
  );
}

async function Listing({ searchParams }: { searchParams: PageProps<"/products">["searchParams"] }) {
  await connection();
  const filters = parseFilters(await searchParams);
  return (
    <ProductListing
      base="/products"
      title="সব পণ্য"
      crumbs={[{ name: "সব পণ্য" }]}
      filters={filters}
    />
  );
}
