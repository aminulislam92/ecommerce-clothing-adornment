import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/shop/json-ld";
import { absUrl, breadcrumbLd, plainText, siteOrigin } from "@/lib/seo";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { after, connection } from "next/server";
import { publicCouponsForProduct, settleFlashSales } from "@/lib/offers";
import { FlashCountdown } from "@/components/shop/flash-countdown";
import { ProductCoupons } from "@/components/shop/product-coupons";
import { RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { getProduct, getRelated, getSite } from "@/lib/catalog";
import { formatBDT } from "@/lib/format";
import { ProductGallery } from "@/components/shop/product-gallery";
import { ShareButtons } from "@/components/shop/share-buttons";
import { ProductPurchase } from "@/components/shop/product-purchase";
import { Shelf } from "@/components/shop/shelf";
import { WishlistButton } from "@/components/shop/wishlist-button";
import { ViewContentTracker } from "@/components/shop/view-content-tracker";
import { getCurrentUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export async function generateMetadata({
  params,
}: PageProps<"/product/[slug]">): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return { title: "পণ্য পাওয়া যায়নি", robots: { index: false } };
  const title = p.nameBn || p.name;
  const description = plainText(p.description) || title;
  const images = p.images.slice(0, 4).map((i) => ({ url: i.url, alt: title }));
  return {
    title,
    description,
    alternates: { canonical: `/product/${p.slug}` },
    openGraph: { title, description, url: `/product/${p.slug}`, images },
    twitter: { card: images.length ? "summary_large_image" : "summary", title, description },
  };
}

export default function ProductPage({ params }: PageProps<"/product/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-[70vh] max-w-6xl animate-pulse px-4 py-6" />}>
      <Product params={params} />
    </Suspense>
  );
}

async function Product({ params }: { params: PageProps<"/product/[slug]">["params"] }) {
  await connection();
  const { slug } = await params;
  const [p, site] = await Promise.all([getProduct(slug), getSite()]);
  if (!p) notFound();
  after(() => settleFlashSales().catch(() => {}));
  const related = await getRelated(p.id, p.categoryId);
  const title = p.nameBn || p.name;
  const siteUrl = await siteOrigin();
  const prices = p.variants.length ? p.variants.map((v) => v.price) : [p.basePrice];
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  const inStock = p.variants.some((v) => v.stock > 0);
  const url = `${siteUrl}/product/${p.slug}`;
  const availability = inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";

  // গুগলের জন্য structured data — দাম, স্টক, ব্র্যান্ড, ছবি আর ব্রেডক্রাম্ব
  const productLd = {
    "@type": "Product",
    "@id": `${url}#product`,
    name: title,
    url,
    image: p.images.map((i) => absUrl(siteUrl, i.url)),
    description: plainText(p.description, 5000) || undefined,
    sku: p.variants[0]?.sku,
    brand: p.brand ? { "@type": "Brand", name: p.brand.name } : undefined,
    offers:
      lowest === highest
        ? {
            "@type": "Offer",
            priceCurrency: "BDT",
            price: lowest.toFixed(2),
            availability,
            itemCondition: "https://schema.org/NewCondition",
            url,
            seller: { "@type": "Organization", name: site.name },
          }
        : {
            "@type": "AggregateOffer",
            priceCurrency: "BDT",
            lowPrice: lowest.toFixed(2),
            highPrice: highest.toFixed(2),
            offerCount: p.variants.length,
            availability,
            url,
          },
  };
  const crumbs = breadcrumbLd(siteUrl, [
    { name: "হোম", path: "/" },
    ...p.categoryPath.map((c) => ({ name: c.nameBn || c.name, path: `/category/${c.slug}` })),
    { name: title, path: `/product/${p.slug}` },
  ]);

  return (
    <div className="mx-auto max-w-6xl">
      <ViewContentTracker productId={p.id} name={title} price={lowest} />
      <JsonLd data={[productLd, crumbs]} />
      <nav aria-label="ব্রেডক্রাম্ব" className="text-muted-foreground px-4 pt-5 text-sm">
        <ol className="flex flex-wrap gap-1.5">
          <li>
            <Link href="/" className="hover:text-foreground">
              হোম
            </Link>
          </li>
          {p.categoryPath.map((c) => (
            <li key={c.slug} className="flex gap-1.5">
              <span aria-hidden>/</span>
              <Link href={`/category/${c.slug}`} className="hover:text-foreground">
                {c.nameBn || c.name}
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <div className="grid gap-8 px-4 py-5 md:grid-cols-2 md:gap-12">
        <ProductGallery images={p.images} title={title} zoom={site.productZoom} />
        <div>
          {p.brand ? (
            <Link
              href={`/products?brand=${p.brand.slug}`}
              className="text-brand text-sm font-medium"
            >
              {p.brand.name}
            </Link>
          ) : null}
          <h1 className="font-display mt-1 text-3xl leading-tight font-bold text-balance">
            {title}
          </h1>
          {p.nameBn ? <p className="text-muted-foreground mt-1 text-sm">{p.name}</p> : null}
          <div className="mt-3">
            <Suspense fallback={<WishlistButton productId={p.id} saved={false} />}>
              <WishlistSlot productId={p.id} />
            </Suspense>
          </div>

          {p.flashEndsAt && inStock ? (
            <FlashCountdown endsAt={p.flashEndsAt} variant="banner" className="mt-5" />
          ) : null}

          <div className="mt-6">
            {p.variants.length ? (
              <ProductPurchase
                title={title}
                attributes={p.attributes}
                variants={p.variants}
                whatsapp={site.whatsapp}
                phone={site.phone}
                productUrl={`${siteUrl}/product/${p.slug}`}
              />
            ) : (
              <p className="text-destructive text-sm font-medium" role="status">
                এই পণ্যটি এখন পাওয়া যাচ্ছে না
              </p>
            )}
          </div>

          <Suspense fallback={null}>
            <CouponSlot
              id={p.id}
              categoryId={p.categoryId}
              price={lowest}
              regular={Math.max(...p.variants.map((v) => v.compareAt ?? v.price), lowest)}
            />
          </Suspense>

          <div className="mt-5">
            <ShareButtons url={`${siteUrl}/product/${p.slug}`} title={title} />
          </div>

          <ul className="mt-8 grid gap-3 border-t pt-6 text-sm">
            <li className="flex gap-3">
              <Truck className="text-brand size-5 shrink-0" />
              ডেলিভারি চার্জ: ঢাকায় {formatBDT(site.deliveryInsideDhaka)}, ঢাকার আশেপাশে{" "}
              {formatBDT(site.deliverySubDhaka)}, সারা দেশে {formatBDT(site.deliveryOutsideDhaka)}।
              কুরিয়ারে ঢাকায় ১–২ দিন, বাইরে ২–৪ দিন।
            </li>
            <li className="flex gap-3">
              <ShieldCheck className="text-brand size-5 shrink-0" />
              ক্যাশ অন ডেলিভারি — পণ্য হাতে পেয়ে টাকা দিন
            </li>
            <li className="flex gap-3">
              <RotateCcw className="text-brand size-5 shrink-0" />
              ডেলিভারির সময় পণ্য দেখে নিন; সমস্যা হলে ফেরত দিন
            </li>
          </ul>

          {p.specs.length ? (
            <section className="mt-8">
              <h2 className="font-display text-xl font-bold">বৈশিষ্ট্য</h2>
              <dl className="bg-background mt-3 divide-y rounded-xl border text-sm">
                {p.specs.map((s) => (
                  <div key={s.label} className="grid grid-cols-[8.5rem_1fr] gap-3 px-4 py-2.5">
                    <dt className="text-muted-foreground">{s.label}</dt>
                    <dd>{s.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {p.description ? (
            <section className="mt-8">
              <h2 className="font-display text-xl font-bold">বিবরণ</h2>
              <p className="text-foreground/85 mt-2 leading-relaxed whitespace-pre-line">
                {p.description}
              </p>
            </section>
          ) : null}
        </div>
      </div>

      <div className="md:px-4">
        <Shelf
          title="একই ধরনের আরো পণ্য"
          href={p.categoryPath.at(-1) ? `/category/${p.categoryPath.at(-1)!.slug}` : undefined}
          products={related}
        />
      </div>
    </div>
  );
}

/** লগইন করা কাস্টমারের জন্য পণ্যটি আগে থেকেই পছন্দের তালিকায় আছে কিনা */
async function WishlistSlot({ productId }: { productId: string }) {
  const user = await getCurrentUser();
  const saved = user
    ? !!(await prisma.wishlistItem.findUnique({
        where: { userId_productId: { userId: user.id, productId } },
        select: { productId: true },
      }))
    : false;
  return <WishlistButton productId={productId} saved={saved} />;
}

async function CouponSlot(p: { id: string; categoryId: string; price: number; regular: number }) {
  const coupons = await publicCouponsForProduct(p);
  return <ProductCoupons coupons={coupons} />;
}
