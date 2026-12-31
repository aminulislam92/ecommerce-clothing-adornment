import type { Metadata } from "next";
import { imgAt, responsive } from "@/lib/image-src";
import Link from "next/link";
import { JsonLd } from "@/components/shop/json-ld";
import { getMarketingPublic } from "@/lib/marketing";
import { absUrl, siteOrigin } from "@/lib/seo";
import { Suspense } from "react";
import { after, connection } from "next/server";
import { settleFlashSales } from "@/lib/offers";
import { Truck } from "lucide-react";
import { getCategoryCovers, getCategoryTree, getHomeData, getSite } from "@/lib/catalog";
import { formatBDT } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { Shelf } from "@/components/shop/shelf";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  await connection();
  // সময় হওয়া ফ্ল্যাশ সেল চালু/বন্ধ — পাতা পাঠানোর পরে
  after(() => settleFlashSales().catch(() => {}));
  const [site, data, categories, covers, mk, origin] = await Promise.all([
    getSite(),
    getHomeData(),
    getCategoryTree(),
    getCategoryCovers(),
    getMarketingPublic(),
    siteOrigin(),
  ]);
  // গুগলের জন্য: দোকানের পরিচয় (লোগো, ফোন, সোশ্যাল) আর সার্চ বক্স
  const sameAs = Object.values(mk.social).filter(Boolean);
  const storeLd = [
    {
      "@type": "OnlineStore",
      "@id": `${origin}/#store`,
      name: site.name,
      url: `${origin}/`,
      ...(site.logo ? { logo: absUrl(origin, site.logo) } : {}),
      ...(site.phone ? { telephone: site.phone } : {}),
      ...(site.address
        ? {
            address: {
              "@type": "PostalAddress",
              streetAddress: site.address,
              addressCountry: "BD",
            },
          }
        : {}),
      ...(sameAs.length ? { sameAs } : {}),
    },
    {
      "@type": "WebSite",
      "@id": `${origin}/#website`,
      name: site.name,
      url: `${origin}/`,
      inLanguage: "bn-BD",
      publisher: { "@id": `${origin}/#store` },
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${origin}/search?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
  ];
  // হিরোতে তিনটি আলাদা ক্যাটাগরির ছবি
  const seen = new Set<string>();
  const heroImages = [...data.featured, ...data.latest]
    .filter((p) => p.image && !seen.has(p.categoryId) && seen.add(p.categoryId))
    .slice(0, 3);

  return (
    <div className="mx-auto max-w-6xl md:px-4">
      <JsonLd data={storeLd} />
      {site.banner ? (
        <Banner
          name={site.name}
          banner={site.banner}
          mobile={site.bannerMobile}
          href={site.bannerLink || "/products"}
          chips={<DeliveryChips site={site} />}
        />
      ) : (
        <TextHero site={site} heroImages={heroImages} />
      )}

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
                      <img
                        src={imgAt(covers[c.slug]!, 240)}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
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

      {data.flash.length ? (
        <div className="rounded-2xl bg-amber-50 md:px-4" data-testid="flash-shelf">
          <Shelf title="⚡ ফ্ল্যাশ সেল" products={data.flash} />
        </div>
      ) : null}
      <Shelf title="অফারে আছে" href="/products?sort=price_asc" products={data.onSale} />
      <Shelf title="নতুন এসেছে" href="/products?sort=new" products={data.latest} />
      <Shelf title="সবচেয়ে জনপ্রিয়" href="/products?sort=popular" products={data.featured} />
    </div>
  );
}

type Site = Awaited<ReturnType<typeof getSite>>;
type HeroProduct = Awaited<ReturnType<typeof getHomeData>>["latest"][number];

/** হিরো: দেশের অনলাইন কেনাকাটার আসল প্রশ্ন — ডেলিভারি কত, টাকা কখন দেব */
function TextHero({ site, heroImages }: { site: Site; heroImages: HeroProduct[] }) {
  return (
    <section className="grid items-center gap-6 px-4 pt-6 pb-4 md:grid-cols-[1.1fr_1fr] md:gap-10 md:px-0 md:pt-10">
      <div>
        <h1 className="font-display text-4xl leading-[1.15] font-extrabold text-balance md:text-5xl">
          পছন্দের পণ্য অর্ডার করুন, টাকা দিন হাতে পেয়ে
        </h1>
        <p className="text-muted-foreground mt-4 max-w-md">
          সারা বাংলাদেশে ক্যাশ অন ডেলিভারি। পণ্য দেখে, মিলিয়ে তারপর মূল্য পরিশোধ করুন।
        </p>
        <DeliveryChips site={site} className="mt-6" />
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
              <img
                {...responsive(p.image!, "(min-width: 768px) 300px, 50vw", 800)}
                alt={p.nameBn || p.name}
                fetchPriority="high"
                className="size-full object-cover"
              />
            </Link>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function DeliveryChips({ site, className = "" }: { site: Site; className?: string }) {
  const rows = [
    ["ঢাকার ভেতরে", site.deliveryInsideDhaka],
    ["ঢাকার আশেপাশে", site.deliverySubDhaka],
    ["ঢাকার বাইরে", site.deliveryOutsideDhaka],
  ] as const;
  return (
    <dl className={`flex flex-wrap gap-2 text-sm ${className}`}>
      {rows.map(([label, fee]) => (
        <div key={label} className="bg-brand-soft flex items-center gap-2 rounded-full px-3 py-1.5">
          <Truck className="text-brand size-4" />
          <dt>{label}</dt>
          <dd className="font-semibold">{formatBDT(fee)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** মালিকের দেওয়া ব্যানার — মোবাইলে আলাদা ছবি থাকলে সেটা */
function Banner({
  name,
  banner,
  mobile,
  href,
  chips,
}: {
  name: string;
  banner: string;
  mobile: string | null;
  href: string;
  chips: React.ReactNode;
}) {
  const external = href.startsWith("http");
  return (
    <section className="pb-4 md:pt-6" aria-label={name}>
      <h1 className="sr-only">{name}</h1>
      <Link
        href={href}
        {...(external ? { target: "_blank", rel: "noopener" } : {})}
        className="focus-visible:ring-brand/40 block overflow-hidden outline-none focus-visible:ring-3 md:rounded-2xl"
      >
        <picture>
          {mobile ? (
            <source
              media="(max-width: 767px)"
              srcSet={responsive(mobile, "100vw").srcSet ?? mobile}
              sizes="100vw"
            />
          ) : null}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            {...responsive(banner, "(min-width: 1152px) 1152px, 100vw")}
            alt={name}
            className="block h-auto w-full"
            fetchPriority="high"
          />
        </picture>
      </Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-4 md:px-0">
        {chips}
        <Link
          href="/products"
          className="bg-brand text-brand-ink focus-visible:ring-brand/40 inline-flex h-11 items-center rounded-full px-6 font-medium outline-none focus-visible:ring-3"
        >
          কেনাকাটা শুরু করুন
        </Link>
      </div>
    </section>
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
