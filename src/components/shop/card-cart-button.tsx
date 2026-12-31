"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Minus, Plus, ShoppingBag } from "lucide-react";
import { addToCart } from "@/actions/cart";
import { quickAddData, type QuickAddData } from "@/actions/quick-add";
import { trackAddToCart } from "@/lib/add-to-cart-track";
import { imgAt } from "@/lib/image-src";
import { toBnDigits } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Price } from "@/components/shop/price";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Variant = QuickAddData["variants"][number];

function useAdd() {
  const router = useRouter();
  return async (v: { id: string; price: number }, title: string, qty: number) => {
    const res = await addToCart(v.id, qty);
    if (!res.ok) {
      toast.error(res.error);
      return false;
    }
    trackAddToCart({ variantId: v.id, title, price: v.price, qty });
    toast.success("কার্টে যোগ হয়েছে", {
      action: { label: "কার্ট দেখুন", onClick: () => router.push("/cart") },
    });
    return true;
  };
}

/**
 * পণ্যের কার্ডে কার্টের বোতাম — একটাই ভ্যারিয়েন্ট হলে চাপলেই কার্টে,
 * সাইজ/রং থাকলে পাতা না বদলে ছোট প্যানেলে বাছাই।
 */
export function CardCartButton({
  slug,
  title,
  price,
  quickVariantId,
  className,
}: {
  className?: string;
  slug: string;
  title: string;
  price: number;
  quickVariantId: string | null;
}) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<QuickAddData | null>(null);
  const add = useAdd();

  function onClick() {
    if (quickVariantId) {
      start(async () => {
        await add({ id: quickVariantId, price }, title, 1);
      });
      return;
    }
    setOpen(true);
    if (!data)
      start(async () => {
        const d = await quickAddData(slug);
        if (!d) {
          setOpen(false);
          toast.error("পণ্যটি এখন পাওয়া যাচ্ছে না");
          return;
        }
        setData(d);
      });
  }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={pending && !!quickVariantId}
        aria-label={`কার্টে যোগ করুন — ${title}`}
        title="কার্টে যোগ করুন"
        className={cn(
          "bg-background/90 text-foreground hover:text-brand focus-visible:ring-brand/40 grid size-9 place-items-center rounded-full shadow-sm transition-colors outline-none focus-visible:ring-3 disabled:opacity-70",
          className,
        )}
      >
        {pending && quickVariantId ? (
          <Loader2 className="size-[18px] animate-spin" aria-hidden />
        ) : (
          <ShoppingBag className="size-[18px]" aria-hidden />
        )}
      </button>
      {quickVariantId ? null : (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="pr-6">{title}</DialogTitle>
              <DialogDescription>সাইজ/রং বেছে কার্টে যোগ করুন</DialogDescription>
            </DialogHeader>
            {data ? (
              <QuickAdd data={data} onDone={() => setOpen(false)} />
            ) : (
              <p className="text-muted-foreground flex items-center gap-2 py-8 text-sm">
                <Loader2 className="size-4 animate-spin" aria-hidden /> খুলছে…
              </p>
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function QuickAdd({ data, onDone }: { data: QuickAddData; onDone: () => void }) {
  const { attributes, variants } = data;
  const first = variants.find((v) => v.stock > 0) ?? variants[0];
  const [picks, setPicks] = useState<Record<string, string>>(first?.options ?? {});
  const [qty, setQty] = useState(1);
  const [pending, start] = useTransition();
  const add = useAdd();

  const matches = (v: Variant, p: Record<string, string>) =>
    attributes.every((a) => !p[a.id] || v.options[a.id] === p[a.id]);
  const selected = attributes.every((a) => picks[a.id])
    ? (variants.find((v) => matches(v, picks)) ?? null)
    : null;
  const shown = selected ?? first;
  const available = (attrId: string, valueId: string) =>
    variants.some((v) => v.stock > 0 && matches(v, { ...picks, [attrId]: valueId }));

  function pick(attrId: string, valueId: string) {
    const next = { ...picks, [attrId]: valueId };
    if (!variants.some((v) => matches(v, next))) {
      const withValue = variants.filter((v) => v.options[attrId] === valueId);
      const best = withValue.find((v) => v.stock > 0) ?? withValue[0];
      if (best) return setPicks(best.options);
    }
    setPicks(next);
    setQty(1);
  }

  const stock = selected?.stock ?? 0;
  const canAdd = !!selected && stock > 0;
  const image = shown?.image ?? data.image;

  return (
    <div className="grid gap-4">
      <div className="flex gap-3">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imgAt(image, 240)}
            alt=""
            className="bg-shelf aspect-[4/5] w-20 shrink-0 rounded-lg object-cover"
          />
        ) : null}
        <div className="grid content-start gap-1">
          {shown ? <Price price={shown.price} compareAt={shown.compareAt} /> : null}
          <p className="text-muted-foreground text-sm" aria-live="polite">
            {!selected
              ? "সব ঘর বাছাই করুন"
              : stock > 0
                ? stock <= 5
                  ? `মাত্র ${toBnDigits(stock)}টি আছে`
                  : "স্টকে আছে"
                : "এটা স্টকে নেই"}
          </p>
          <Link
            href={`/product/${data.slug}`}
            className="text-brand text-sm underline-offset-2 hover:underline"
            onClick={onDone}
          >
            পুরো বিবরণ দেখুন
          </Link>
        </div>
      </div>

      {attributes.map((a) => (
        <fieldset key={a.id} className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">
            {a.name}
            {picks[a.id] ? (
              <span className="text-muted-foreground font-normal">
                : {a.values.find((v) => v.id === picks[a.id])?.value}
              </span>
            ) : null}
          </legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={a.name}>
            {a.values.map((v) => {
              const on = picks[a.id] === v.id;
              const ok = available(a.id, v.id);
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={ok ? v.value : `${v.value} (স্টক শেষ)`}
                  onClick={() => pick(a.id, v.id)}
                  className={cn(
                    "relative min-h-10 min-w-10 rounded-lg border px-3 text-sm",
                    on && "border-brand ring-brand/30 ring-2",
                    !ok && "text-muted-foreground line-through opacity-60",
                    a.kind === "COLOR" && v.hex && "px-0",
                  )}
                >
                  {a.kind === "COLOR" && v.hex ? (
                    <span
                      aria-hidden
                      className="m-1 block size-8 rounded-md border"
                      style={{ backgroundColor: v.hex }}
                    />
                  ) : (
                    v.value
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}

      <div className="flex items-center gap-3">
        <div className="flex items-center rounded-full border" role="group" aria-label="পরিমাণ">
          <button
            type="button"
            aria-label="কমান"
            className="grid size-10 place-items-center disabled:opacity-40"
            disabled={qty <= 1}
            onClick={() => setQty((q) => Math.max(1, q - 1))}
          >
            <Minus className="size-4" />
          </button>
          <span className="w-8 text-center text-sm font-medium" aria-live="polite">
            {toBnDigits(qty)}
          </span>
          <button
            type="button"
            aria-label="বাড়ান"
            className="grid size-10 place-items-center disabled:opacity-40"
            disabled={!canAdd || qty >= stock}
            onClick={() => setQty((q) => Math.min(stock, q + 1))}
          >
            <Plus className="size-4" />
          </button>
        </div>
        <Button
          type="button"
          size="lg"
          className="flex-1"
          disabled={!canAdd || pending}
          onClick={() =>
            start(async () => {
              if (selected && (await add(selected, data.title, qty))) onDone();
            })
          }
        >
          <ShoppingBag aria-hidden /> কার্টে যোগ করুন
        </Button>
      </div>
    </div>
  );
}
