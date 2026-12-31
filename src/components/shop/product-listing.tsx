import Link from "next/link";
import { getAttributeSlugs, getFacets, getProducts, type ProductFilters } from "@/lib/catalog";
import { filterHref, keepKnownAttrs } from "@/lib/catalog-params";
import { toBnDigits } from "@/lib/format";
import { Filters, SortSelect } from "@/components/shop/filters";
import { ProductGrid } from "@/components/shop/shelf";

type Crumb = { name: string; href?: string };

export async function ProductListing({
  base,
  title,
  crumbs = [],
  filters,
}: {
  base: string;
  title: string;
  crumbs?: Crumb[];
  filters: ProductFilters;
}) {
  filters = keepKnownAttrs(filters, await getAttributeSlugs());
  const [result, facets] = await Promise.all([
    getProducts(filters),
    getFacets({ category: filters.category, q: filters.q }),
  ]);
  // URL-এ রাখার মতো ফিল্টার (category পাথে থাকে, page আলাদা)
  const { attrs, ...rest } = filters;
  const current = { ...rest, ...attrs, category: undefined, page: undefined };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {crumbs.length ? (
        <nav aria-label="ব্রেডক্রাম্ব" className="text-muted-foreground mb-3 text-sm">
          <ol className="flex flex-wrap gap-1.5">
            <li>
              <Link href="/" className="hover:text-foreground">
                হোম
              </Link>
            </li>
            {crumbs.map((c) => (
              <li key={c.name} className="flex gap-1.5">
                <span aria-hidden>/</span>
                {c.href ? (
                  <Link href={c.href} className="hover:text-foreground">
                    {c.name}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-foreground">
                    {c.name}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}

      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">{title}</h1>
          <p className="text-muted-foreground mt-1 text-sm">{toBnDigits(result.total)}টি পণ্য</p>
        </div>
        <div className="flex w-full items-center justify-between gap-2 md:w-auto">
          <Filters mode="mobile" action={base} current={current} facets={facets} />
          <form id="sort-form" action={base} method="get" className="flex items-center gap-2">
            {Object.entries(current).map(([k, v]) =>
              k !== "sort" && v !== undefined ? (
                <input
                  key={k}
                  type="hidden"
                  name={k === "inStock" ? "stock" : k}
                  value={v === true ? "1" : String(v)}
                />
              ) : null,
            )}
            <SortSelect current={filters.sort} />
          </form>
        </div>
      </div>

      <div className="grid gap-8 md:grid-cols-[220px_1fr]">
        {/* মোবাইলে ফিল্টার উপরের সারিতে, ডেস্কটপে বাঁ পাশে */}
        <Filters mode="desktop" action={base} current={current} facets={facets} />
        <div>
          {result.items.length ? (
            <>
              <h2 className="sr-only">পণ্যের তালিকা</h2>
              <ProductGrid products={result.items} />
            </>
          ) : (
            <div className="bg-shelf rounded-2xl px-6 py-16 text-center">
              <p className="font-display text-xl font-bold">এই ফিল্টারে কোনো পণ্য পাওয়া যায়নি</p>
              <p className="text-muted-foreground mt-2 text-sm">
                ফিল্টার কমিয়ে বা অন্য শব্দে খুঁজে দেখুন।
              </p>
              <Link
                href={base}
                className="bg-background mt-5 inline-block rounded-full border px-5 py-2 text-sm"
              >
                সব ফিল্টার মুছুন
              </Link>
            </div>
          )}

          {result.pages > 1 ? (
            <nav aria-label="পেজ" className="mt-10 flex items-center justify-center gap-2 text-sm">
              {result.page > 1 ? (
                <Link
                  href={filterHref(base, current, { page: String(result.page - 1) })}
                  className="rounded-full border px-4 py-2"
                >
                  আগের
                </Link>
              ) : null}
              <span className="text-muted-foreground px-3">
                {toBnDigits(result.page)} / {toBnDigits(result.pages)}
              </span>
              {result.page < result.pages ? (
                <Link
                  href={filterHref(base, current, { page: String(result.page + 1) })}
                  className="rounded-full border px-4 py-2"
                >
                  পরের
                </Link>
              ) : null}
            </nav>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ListingSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="bg-shelf mb-6 h-9 w-48 animate-pulse rounded" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="bg-shelf aspect-[4/5] animate-pulse rounded-xl" />
        ))}
      </div>
    </div>
  );
}
