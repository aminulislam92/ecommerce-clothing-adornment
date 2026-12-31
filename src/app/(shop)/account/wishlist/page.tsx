import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, Heart } from "lucide-react";
import { requireUser } from "@/lib/dal";
import { getWishlistCards } from "@/lib/catalog";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductCard } from "@/components/shop/product-card";
import { RemoveFromWishlist } from "@/components/shop/wishlist-button";

export const metadata: Metadata = { title: "পছন্দের তালিকা", robots: { index: false } };

export default function WishlistPage() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-8">
      <Link
        href="/account"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ChevronLeft className="size-4" /> আমার অ্যাকাউন্ট
      </Link>
      <h1 className="font-display mt-2 mb-5 text-2xl font-bold">পছন্দের তালিকা</h1>
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
        <Wishlist />
      </Suspense>
    </section>
  );
}

async function Wishlist() {
  const user = await requireUser("/account/wishlist");
  const products = await getWishlistCards(user.id);
  if (products.length === 0)
    return (
      <div className="rounded-xl border border-dashed p-8 text-center">
        <Heart className="text-muted-foreground mx-auto size-8" />
        <p className="text-muted-foreground mt-3 text-sm">
          কোনো পণ্য পছন্দের তালিকায় নেই। পণ্যের পেজে “পছন্দের তালিকায় রাখুন” চাপলে এখানে জমা হবে।
        </p>
        <Link
          href="/products"
          className="bg-brand text-brand-ink mt-4 inline-flex h-11 items-center rounded-full px-6 font-medium"
        >
          পণ্য দেখুন
        </Link>
      </div>
    );
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4">
      {products.map((p) => (
        <li key={p.id} className="relative">
          <RemoveFromWishlist productId={p.id} title={p.nameBn || p.name} />
          <ProductCard product={p} heart={false} />
        </li>
      ))}
    </ul>
  );
}
