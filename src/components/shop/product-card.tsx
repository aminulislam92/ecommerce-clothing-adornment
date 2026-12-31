import Link from "next/link";
import { responsive } from "@/lib/image-src";
import type { ProductCard as Card } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { DiscountTag, Price } from "@/components/shop/price";
import { CardHeart } from "@/components/shop/wishlist-button";
import { FlashCountdown } from "@/components/shop/flash-countdown";
import { CardCartButton } from "@/components/shop/card-cart-button";

export function ProductCard({
  product,
  className,
  heart = true,
  cart = true,
}: {
  product: Card;
  className?: string;
  /** কোণে ♡ বোতাম — পছন্দের তালিকার পেজে বন্ধ (সেখানে সরানোর বোতাম আছে) */
  heart?: boolean;
  /** ♡-এর পাশে কার্টে যোগ করার বোতাম */
  cart?: boolean;
}) {
  const title = product.nameBn || product.name;
  return (
    <div className={cn("relative", className)}>
      {heart ? <CardHeart productId={product.id} title={title} /> : null}
      {cart && product.inStock ? (
        // ♡-এর (বা পছন্দের পাতায় "সরান"-এর) নিচে; লিংকের বাইরে (লিংকের ভেতরে বোতাম রাখা যায় না)
        <CardCartButton
          slug={product.slug}
          title={title}
          price={product.price}
          quickVariantId={product.quickVariantId ?? null}
          className="absolute top-[3.25rem] left-2 z-10"
        />
      ) : null}
      <Link
        href={`/product/${product.slug}`}
        className="group focus-visible:ring-brand/40 block rounded-xl outline-none focus-visible:ring-3"
      >
        <div className="bg-shelf relative aspect-[4/5] overflow-hidden rounded-xl">
          {product.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              {...responsive(
                product.image,
                "(min-width: 1024px) 240px, (min-width: 768px) 30vw, 50vw",
                800,
              )}
              alt={title}
              loading="lazy"
              className={cn(
                "size-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none",
                !product.inStock && "opacity-60 grayscale",
              )}
            />
          ) : null}
          {product.discount && product.inStock ? (
            <DiscountTag percent={product.discount} className="absolute top-3 right-0" />
          ) : null}
          {product.flashEndsAt && product.inStock ? (
            <FlashCountdown endsAt={product.flashEndsAt} className="absolute bottom-2 left-2" />
          ) : null}
          {!product.inStock ? (
            <span className="bg-background/90 absolute inset-x-3 bottom-3 rounded-md py-1 text-center text-sm font-medium">
              স্টক শেষ
            </span>
          ) : null}
        </div>
        <div className="px-0.5 pt-2.5">
          <h3 className="text-foreground/90 line-clamp-2 text-sm leading-snug">{title}</h3>
          <Price
            price={product.price}
            maxPrice={product.maxPrice}
            compareAt={product.compareAt}
            className="mt-1"
          />
        </div>
      </Link>
    </div>
  );
}
