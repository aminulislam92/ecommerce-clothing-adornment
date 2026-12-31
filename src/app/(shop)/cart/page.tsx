import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ShoppingBag } from "lucide-react";
import { getCartLines } from "@/lib/cart";
import { formatBDT } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { CartLineRow } from "@/components/shop/cart-line";
import { OfferNudges } from "@/components/shop/offer-nudges";
import { getAutoOffers } from "@/lib/offers";
import { autoOfferFor } from "@/lib/pricing";

export const metadata: Metadata = { title: "কার্ট", robots: { index: false } };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="font-display text-2xl font-bold">আপনার কার্ট</h1>
      <Suspense fallback={<Skeleton className="mt-6 h-64 w-full rounded-2xl" />}>
        <CartContent />
      </Suspense>
    </div>
  );
}

async function CartContent() {
  const lines = await getCartLines();
  if (lines.length === 0) {
    return (
      <div className="bg-background mt-6 grid place-items-center gap-3 rounded-2xl border px-6 py-14 text-center">
        <ShoppingBag className="text-muted-foreground size-10" strokeWidth={1.5} />
        <p className="font-medium">কার্টে এখনো কিছু নেই</p>
        <p className="text-muted-foreground text-sm">
          পছন্দের পণ্যে &ldquo;কার্টে যোগ করুন&rdquo; চাপুন।
        </p>
        <Link
          href="/products"
          className="bg-brand text-brand-ink mt-2 rounded-full px-6 py-2.5 font-medium"
        >
          পণ্য দেখুন
        </Link>
      </div>
    );
  }

  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const auto = autoOfferFor(subtotal, await getAutoOffers());
  const blocked = lines.some((l) => !l.available);

  return (
    <div className="mt-4 grid gap-6 md:grid-cols-[1fr_18rem] md:items-start">
      <ul className="bg-background divide-y rounded-2xl border px-4">
        {lines.map((l) => (
          <CartLineRow key={l.id} line={l} />
        ))}
      </ul>
      <aside className="bg-background sticky top-24 grid gap-3 rounded-2xl border p-4">
        <div className="flex justify-between text-sm">
          <span>সাবটোটাল ({count}টি)</span>
          <span className="font-semibold">{formatBDT(subtotal)}</span>
        </div>
        {auto.discount ? (
          <div className="flex justify-between text-sm text-emerald-700">
            <span>অফার ছাড় ({auto.label})</span>
            <span>−{formatBDT(auto.discount)}</span>
          </div>
        ) : null}
        <p className="text-muted-foreground text-xs">
          {auto.freeDelivery
            ? "এই অর্ডারে ডেলিভারি ফ্রি!"
            : "ডেলিভারি চার্জ চেকআউটে জেলা অনুযায়ী যোগ হবে।"}
        </p>
        <OfferNudges nudges={auto.nudges} />
        {blocked ? (
          <p className="text-destructive text-sm" role="alert">
            স্টক শেষ হওয়া পণ্য সরিয়ে বা পরিমাণ কমিয়ে তারপর অর্ডার করুন।
          </p>
        ) : null}
        <Link
          href="/checkout"
          aria-disabled={blocked}
          className={
            "bg-brand text-brand-ink grid h-12 place-items-center rounded-full font-medium" +
            (blocked ? " pointer-events-none opacity-50" : "")
          }
        >
          অর্ডার করতে এগিয়ে যান
        </Link>
        <Link href="/products" className="text-muted-foreground text-center text-sm">
          আরো কেনাকাটা করুন
        </Link>
      </aside>
    </div>
  );
}
