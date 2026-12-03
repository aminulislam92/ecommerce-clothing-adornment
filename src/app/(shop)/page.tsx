import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Truck } from "lucide-react";
import { getCategoryCovers, getCategoryTree, getHomeData, getSite } from "@/lib/catalog";
import { formatBDT } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { Shelf } from "@/components/shop/shelf";

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  await connection();
  const [site, data, categories, covers] = await Promise.all([
    getSite(),
    getHomeData(),
    getCategoryTree(),
    getCategoryCovers(),
  ]);
  // হিরোতে তিনটি আলাদা ক্যাটাগরির ছবি
  const seen = new Set<string>();
  const heroImages = [...data.featured, ...data.latest]
    .filter((p) => p.image && !seen.has(p.categoryId) && seen.add(p.categoryId))
    .slice(0, 3);

  return (
    <div className="mx-auto max-w-6xl md:px-4">
      {/* হিরো: দেশের অনলাইন কেনাকাটার আসল প্রশ্ন — ডেলিভারি কত, টাকা কখন দেব */}
      <section className="grid items-center gap-6 px-4 pt-6 pb-4 md:grid-cols-[1.1fr_1fr] md:gap-10 md:px-0 md:pt-10">
        <div>
          <h1 className="font-display text-4xl leading-[1.15] font-extrabold text-balance md:text-5xl">
            পছন্দের পণ্য অর্ডার করুন, টাকা দিন হাতে পেয়ে
          </h1>
          <p className="text-muted-foreground mt-4 max-w-md">
            সারা বাংলাদেশে ক্যাশ অন ডেলিভারি। পণ্য দেখে, মিলিয়ে তারপর মূল্য পরিশোধ করুন।
          </p>
          <dl className="mt-6 flex flex-wrap gap-2 text-sm">
            <div className="bg-brand-soft flex items-center gap-2 rounded-full px-3 py-1.5">
              <Truck className="text-brand size-4" />
              <dt>ঢাকার ভেতরে</dt>
              <dd className="font-semibold">{formatBDT(site.deliveryInsideDhaka)}</dd>
            </div>
            <div className="bg-brand-soft flex items-center gap-2 rounded-full px-3 py-1.5">
              <Truck className="text-brand size-4" />
              <dt>ঢাকার আশেপাশে</dt>
              <dd className="font-semibold">{formatBDT(site.deliverySubDhaka)}</dd>
            </div>
            <div className="bg-brand-soft flex items-center gap-2 rounded-full px-3 py-1.5">
              <Truck className="text-brand size-4" />
              <dt>ঢাকার বাইরে</dt>
              <dd className="font-semibold">{formatBDT(site.deliveryOutsideDhaka)}</dd>
            </div>
          </dl>
          <Link
            href="/products"
            className="bg-brand text-brand-ink focus-visible:ring-brand/40 mt-7 inline-flex h-12 items-center rounded-full px-7 font-medium outline-none focus-visible:ring-3"
          >
            কেনাকাটা শুরু করুন
          </Link>
        </div>
        {heroImages.length === 3 ? (
          <div className="grid h-72 grid-cols-[1.3fr_1fr] grid-rows-2 gap-3 md:h-[26rem]">
            {heroImages.map((p, i) => (
              <Link
                key={p.id}
                href={`/product/${p.slug}`}
                className={`bg-shelf overflow-hidden rounded-2xl ${i === 0 ? "row-span-2" : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.image!} alt={p.nameBn || p.name} className="size-full object-cover" />
              </Link>
            ))}
          </div>
        ) : null}
      </section>

      {categories.length ? (
        <section className="py-6" aria-labelledby="cat-heading">
          <h2 id="cat-heading" className="font-display mb-4 px-4 text-2xl font-bold md:px-0">
            ক্যাটাগরি
          </h2>
          <ul className="shelf-scroll flex gap-4 overflow-x-auto px-4 md:grid md:grid-cols-6 md:px-0">
            {categories.map((c) => (
              <li key={c.id} className="w-24 shrink-0 md:w-auto">
                <Link href={`/category/${c.slug}`} className="group block text-center">
                  <span className="bg-shelf ring-brand/40 mx-auto block aspect-square w-full overflow-hidden rounded-full group-focus-visible:ring-3">
                    {covers[c.slug] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={covers[c.slug]!} alt="" className="size-full object-cover" />
                    ) : null}
                  </span>
                  <span className="group-hover:text-brand mt-2 block text-sm font-medium">
                    {c.nameBn || c.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Shelf title="অফারে আছে" href="/products?sort=price_asc" products={data.onSale} />
      <Shelf title="নতুন এসেছে" href="/products?sort=new" products={data.latest} />
      <Shelf title="সবচেয়ে জনপ্রিয়" href="/products?sort=popular" products={data.featured} />
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-8">
      <Skeleton className="h-10 w-3/4" />
      <Skeleton className="h-72 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="aspect-[4/5] rounded-xl" />
        ))}
      </div>
    </div>
  );
}
