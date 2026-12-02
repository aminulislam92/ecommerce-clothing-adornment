import Link from "next/link";
import type { ProductCard as Card } from "@/lib/catalog";
import { ProductCard } from "@/components/shop/product-card";

// শিরোনাম + অনুভূমিক স্ক্রল করা পণ্যের সারি (ডেস্কটপে ৫ কলাম গ্রিড)
export function Shelf({
  title,
  href,
  products,
}: {
  title: string;
  href?: string;
  products: Card[];
}) {
  if (products.length === 0) return null;
  return (
    <section className="py-6">
      <div className="mb-4 flex items-end justify-between gap-4 px-4 md:px-0">
        <h2 className="font-display text-2xl font-bold">{title}</h2>
        {href ? (
          <Link
            href={href}
            className="text-brand shrink-0 text-sm font-medium underline-offset-4 hover:underline"
          >
            সব দেখুন
          </Link>
        ) : null}
      </div>
      <div className="shelf-scroll flex gap-3 overflow-x-auto px-4 md:grid md:grid-cols-5 md:gap-5 md:overflow-visible md:px-0">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} className="w-40 shrink-0 sm:w-48 md:w-auto" />
        ))}
      </div>
    </section>
  );
}

export function ProductGrid({ products }: { products: Card[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}
