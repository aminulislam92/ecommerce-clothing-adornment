"use client";

import { imgAt } from "@/lib/image-src";
import Link from "next/link";
import { useTransition } from "react";
import { toast } from "sonner";
import { Minus, Plus, Trash2 } from "lucide-react";
import { removeCartItem, updateCartItem } from "@/actions/cart";
import { MAX_LINE_QTY_CLIENT } from "@/lib/cart-limits";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CartLine } from "@/lib/cart";

export function CartLineRow({ line }: { line: CartLine }) {
  const [pending, startTransition] = useTransition();
  const max = Math.min(line.stock, MAX_LINE_QTY_CLIENT);

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
    });

  return (
    <li className={cn("flex gap-3 py-4", pending && "opacity-60")}>
      <Link
        href={`/product/${line.slug}`}
        className="bg-shelf size-20 shrink-0 overflow-hidden rounded-xl"
      >
        {line.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imgAt(line.image, 240)} alt="" className="size-full object-cover" />
        ) : null}
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={`/product/${line.slug}`} className="line-clamp-2 text-sm font-medium">
          {line.title}
        </Link>
        {line.variantInfo ? (
          <p className="text-muted-foreground mt-0.5 text-xs">{line.variantInfo}</p>
        ) : null}
        {!line.available ? (
          <p className="text-destructive mt-1 text-xs font-medium">
            {line.stock === 0 ? "স্টক শেষ — সরিয়ে দিন" : `স্টকে আছে মাত্র ${line.stock}টি`}
          </p>
        ) : null}
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center rounded-full border">
            <button
              type="button"
              aria-label="কমান"
              disabled={pending || line.quantity <= 1}
              onClick={() => run(() => updateCartItem(line.id, line.quantity - 1))}
              className="grid size-9 place-items-center disabled:opacity-40"
            >
              <Minus className="size-3.5" />
            </button>
            <span className="w-7 text-center text-sm font-medium" aria-live="polite">
              {line.quantity}
            </span>
            <button
              type="button"
              aria-label="বাড়ান"
              disabled={pending || line.quantity >= max}
              onClick={() => run(() => updateCartItem(line.id, line.quantity + 1))}
              className="grid size-9 place-items-center disabled:opacity-40"
            >
              <Plus className="size-3.5" />
            </button>
          </div>
          <p className="font-semibold">{formatBDT(line.price * line.quantity)}</p>
        </div>
      </div>
      <button
        type="button"
        aria-label={`${line.title} সরান`}
        disabled={pending}
        onClick={() => run(() => removeCartItem(line.id))}
        className="text-muted-foreground hover:text-destructive grid size-9 shrink-0 place-items-center self-start"
      >
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}
