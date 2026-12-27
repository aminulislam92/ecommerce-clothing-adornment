import { formatBDT, toBnDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Price({
  price,
  maxPrice,
  compareAt,
  size = "md",
  className,
}: {
  price: number;
  maxPrice?: number | null;
  compareAt?: number | null;
  size?: "md" | "lg";
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-2", className)}>
      <span
        className={cn(
          "font-display text-foreground font-bold",
          size === "lg" ? "text-3xl" : "text-lg",
        )}
      >
        {formatBDT(price)}
        {maxPrice && maxPrice > price ? `–${formatBDT(maxPrice).replace(/^৳\s?/, "")}` : null}
      </span>
      {compareAt && !(maxPrice && maxPrice > price) ? (
        <s className={cn("text-muted-foreground", size === "lg" ? "text-base" : "text-sm")}>
          {formatBDT(compareAt)}
        </s>
      ) : null}
    </div>
  );
}

export function DiscountTag({ percent, className }: { percent: number; className?: string }) {
  return <span className={cn("price-tag text-sm", className)}>{toBnDigits(percent)}% ছাড়</span>;
}
