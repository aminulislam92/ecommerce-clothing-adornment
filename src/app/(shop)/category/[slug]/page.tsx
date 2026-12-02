import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getCategoryBySlug } from "@/lib/catalog";
import { parseFilters } from "@/lib/catalog-params";
import { ListingSkeleton, ProductListing } from "@/components/shop/product-listing";

export async function generateMetadata({
  params,
}: PageProps<"/category/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = await getCategoryBySlug(slug);
  return { title: c ? c.nameBn || c.name : "ক্যাটাগরি" };
}

export default function CategoryPage(props: PageProps<"/category/[slug]">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <Category {...props} />
    </Suspense>
  );
}

async function Category({ params, searchParams }: PageProps<"/category/[slug]">) {
  await connection();
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();
  const filters = { ...parseFilters(await searchParams), category: slug };
  const crumbs = category.path.map((c, i) => ({
    name: c.nameBn || c.name,
    href: i < category.path.length - 1 ? `/category/${c.slug}` : undefined,
  }));
  return (
    <ProductListing
      base={`/category/${slug}`}
      title={category.nameBn || category.name}
      crumbs={crumbs}
      filters={filters}
    />
  );
}
