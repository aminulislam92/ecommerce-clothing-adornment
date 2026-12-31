import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getCategoryBySlug, getSite } from "@/lib/catalog";
import { breadcrumbLd, listingSeo, siteOrigin } from "@/lib/seo";
import { JsonLd } from "@/components/shop/json-ld";
import { parseFilters } from "@/lib/catalog-params";
import { ListingSkeleton, ProductListing } from "@/components/shop/product-listing";

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/category/[slug]">): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const [c, site] = await Promise.all([getCategoryBySlug(slug), getSite()]);
  if (!c) return { title: "ক্যাটাগরি", robots: { index: false } };
  const name = c.nameBn || c.name;
  const description = `${name} — ${site.name}-এ অনলাইনে অর্ডার করুন, সারা দেশে ক্যাশ অন ডেলিভারি।`;
  return {
    title: name,
    description,
    ...listingSeo(`/category/${c.slug}`, await searchParams),
    openGraph: {
      title: name,
      description,
      url: `/category/${c.slug}`,
      ...(c.image ? { images: [c.image] } : {}),
    },
  };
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
  const origin = await siteOrigin();
  const crumbs = category.path.map((c, i) => ({
    name: c.nameBn || c.name,
    href: i < category.path.length - 1 ? `/category/${c.slug}` : undefined,
  }));
  return (
    <>
      <JsonLd
        data={breadcrumbLd(origin, [
          { name: "হোম", path: "/" },
          ...category.path.map((c) => ({ name: c.nameBn || c.name, path: `/category/${c.slug}` })),
        ])}
      />
      <ProductListing
        base={`/category/${slug}`}
        title={category.nameBn || category.name}
        crumbs={crumbs}
        filters={filters}
      />
    </>
  );
}
