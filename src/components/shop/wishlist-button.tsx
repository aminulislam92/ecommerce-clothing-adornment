"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart, X } from "lucide-react";
import { useWishlist } from "@/components/shop/wishlist-store";
import { cn } from "@/lib/utils";

/** পণ্যের পেজে পছন্দের তালিকায় রাখার বোতাম — লগইন না থাকলে লগইনে নিয়ে যায় */
export function WishlistButton({ productId, saved }: { productId: string; saved: boolean }) {
  const store = useWishlist();
  // দোকানের সাধারণ অবস্থা আসার আগে সার্ভারের দেওয়া মান
  const on = store?.ids ? store.has(productId) : saved;
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={store?.pending(productId)}
      onClick={() => store?.toggle(productId)}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
        on ? "border-brand bg-brand-soft text-brand" : "hover:border-foreground/30",
      )}
    >
      <Heart className={cn("size-4", on && "fill-current")} />
      {on ? "পছন্দের তালিকায় আছে" : "পছন্দের তালিকায় রাখুন"}
    </button>
  );
}

/** পণ্যের কার্ডের কোণে ছোট ♡ — কার্ডের লিংকের বাইরে (লিংকের ভেতরে বোতাম রাখা যায় না) */
export function CardHeart({ productId, title }: { productId: string; title: string }) {
  const store = useWishlist();
  if (!store) return null;
  const on = store.has(productId);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `${title} পছন্দের তালিকা থেকে সরান` : `${title} পছন্দের তালিকায় রাখুন`}
      disabled={store.pending(productId)}
      onClick={() => store.toggle(productId)}
      className={cn(
        "bg-background/90 absolute top-2 left-2 z-10 grid size-9 place-items-center rounded-full shadow-sm transition-colors",
        "focus-visible:ring-brand/40 outline-none focus-visible:ring-3",
        on ? "text-brand" : "text-foreground/70 hover:text-brand",
      )}
    >
      <Heart className={cn("size-[18px]", on && "fill-current")} />
    </button>
  );
}

/** পছন্দের তালিকার পেজে কার্ডের ওপরের ছোট সরানোর বোতাম */
export function RemoveFromWishlist({ productId, title }: { productId: string; title: string }) {
  const store = useWishlist();
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label={`${title} পছন্দের তালিকা থেকে সরান`}
      disabled={pending}
      onClick={() =>
        start(async () => {
          // দোকানের সাধারণ অবস্থা দিয়ে — হেডারের সংখ্যাও কমে
          const saved = store ? await store.toggle(productId) : null;
          if (saved === false) router.refresh();
        })
      }
      className="bg-background/90 absolute top-2 left-2 z-10 grid size-8 place-items-center rounded-full border shadow-sm disabled:opacity-50"
    >
      <X className="size-4" />
    </button>
  );
}
