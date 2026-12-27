"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Heart, X } from "lucide-react";
import { toggleWishlist } from "@/actions/account";
import { cn } from "@/lib/utils";

/** পণ্যের পেজে পছন্দের তালিকায় রাখার বোতাম — লগইন না থাকলে লগইনে নিয়ে যায় */
export function WishlistButton({ productId, saved }: { productId: string; saved: boolean }) {
  const [on, setOn] = useState(saved);
  const [pending, start] = useTransition();
  const router = useRouter();
  const pathname = usePathname();

  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={pending}
      onClick={() =>
        start(async () => {
          setOn(!on);
          const r = await toggleWishlist(productId);
          if (r.ok) {
            setOn(r.saved);
            toast.success(r.saved ? "পছন্দের তালিকায় রাখা হয়েছে" : "পছন্দের তালিকা থেকে সরানো হয়েছে");
            return;
          }
          setOn(on);
          if (r.needLogin) {
            toast("পছন্দের তালিকা রাখতে লগইন করুন");
            router.push(`/login?callbackUrl=${encodeURIComponent(pathname)}`);
          } else toast.error(r.error);
        })
      }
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

/** পছন্দের তালিকার পেজে কার্ডের ওপরের ছোট সরানোর বোতাম */
export function RemoveFromWishlist({ productId, title }: { productId: string; title: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label={`${title} পছন্দের তালিকা থেকে সরান`}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await toggleWishlist(productId);
          if (r.ok) {
            toast.success("সরানো হয়েছে");
            router.refresh();
          } else if (!r.needLogin) toast.error(r.error);
        })
      }
      className="bg-background/90 absolute top-2 left-2 z-10 grid size-8 place-items-center rounded-full border shadow-sm disabled:opacity-50"
    >
      <X className="size-4" />
    </button>
  );
}
