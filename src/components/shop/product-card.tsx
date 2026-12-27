import Link from "next/link";
import type { ProductCard as Card } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { DiscountTag, Price } from "@/components/shop/price";

export function ProductCard({ product, className }: { product: Card; className?: string }) {
  const title = product.nameBn || product.name;
  return (
    <Link
      href={`/product/${product.slug}`}
      className={cn(
        "group focus-visible:ring-brand/40 block rounded-xl outline-none focus-visible:ring-3",
        className,
      )}
    >
      <div className="bg-shelf relative aspect-[4/5] overflow-hidden rounded-xl">
        {product.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image}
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
  );
}
