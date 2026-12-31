"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import { useWishlistCount } from "@/components/shop/wishlist-store";
import { toBnDigits } from "@/lib/format";

// হেডারে (ডেস্কটপ) পছন্দের তালিকার আইকন — কার্টের পাশে, রাখা পণ্যের সংখ্যাসহ
export function WishlistLink() {
  const count = useWishlistCount();
  return (
    <Link
      href="/account/wishlist"
      aria-label={count ? `পছন্দের তালিকা, ${count}টি পণ্য` : "পছন্দের তালিকা"}
      className="relative hidden size-10 place-items-center rounded-full md:ml-2 md:grid"
    >
      <Heart className="size-5" />
      {count ? (
        <span className="bg-brand text-brand-ink absolute top-0.5 right-0 grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 text-[11px] leading-none font-semibold">
          {toBnDigits(count)}
        </span>
      ) : null}
    </Link>
  );
}
