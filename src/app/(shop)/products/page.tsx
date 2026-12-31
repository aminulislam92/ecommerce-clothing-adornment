import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { parseFilters } from "@/lib/catalog-params";
import { listingSeo } from "@/lib/seo";
import { ListingSkeleton, ProductListing } from "@/components/shop/product-listing";

export async function generateMetadata({ searchParams }: PageProps<"/products">): Promise<Metadata> {
  await connection();
  return { title: "সব পণ্য", ...listingSeo("/products", await searchParams) };
}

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
