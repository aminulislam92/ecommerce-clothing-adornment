import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { parseFilters } from "@/lib/catalog-params";
import { SearchBox } from "@/components/shop/search-box";
import { ListingSkeleton, ProductListing } from "@/components/shop/product-listing";

export const metadata: Metadata = { title: "খুঁজুন", robots: { index: false } };

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <Results searchParams={searchParams} />
    </Suspense>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  await connection();
  const filters = parseFilters(await searchParams);
  if (!filters.q) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10">
        <h1 className="font-display mb-4 text-3xl font-bold">কী খুঁজছেন?</h1>
        <SearchBox autoFocus />
      </div>
    );
  }
  return (
    <ProductListing
      base="/search"
      title={`"${filters.q}"`}
      crumbs={[{ name: "সার্চ ফলাফল" }]}
      filters={filters}
    />
  );
}
