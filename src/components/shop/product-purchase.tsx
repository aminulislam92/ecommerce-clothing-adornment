"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Minus, Phone, Plus, ShoppingBag } from "lucide-react";
import { addToCart } from "@/actions/cart";
import { trackServerEvent } from "@/actions/marketing-events";
import { newEventId, track } from "@/lib/track-client";
import { formatBDT, toBnDigits } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DiscountTag, Price } from "@/components/shop/price";

type Variant = {
  id: string;
  size: string | null;
  color: string | null;
  sku: string;
  price: number;
  compareAt: number | null;
  stock: number;
};

const noopSubscribe = () => () => {};

export function ProductPurchase({
  title,
  variants,
  whatsapp,
  phone,
  productUrl,
}: {
  title: string;
  variants: Variant[];
  whatsapp: string | null;
  phone: string | null;
  productUrl: string;
}) {
  const sizes = useMemo(
    () => [...new Set(variants.map((v) => v.size).filter(Boolean))] as string[],
    [variants],
  );
  const colors = useMemo(
    () => [...new Set(variants.map((v) => v.color).filter(Boolean))] as string[],
    [variants],
  );
  const firstInStock = variants.find((v) => v.stock > 0) ?? variants[0];
  const [size, setSize] = useState(firstInStock?.size ?? null);
  const [color, setColor] = useState(firstInStock?.color ?? null);
  const [qty, setQty] = useState(1);
  // ক্যাটালগ/বিজ্ঞাপন থেকে ?v=<ভ্যারিয়েন্ট> নিয়ে এলে সেটাই বাছাই করা থাকে
  const urlVariant = useSyncExternalStore(
    noopSubscribe,
    () => new URLSearchParams(window.location.search).get("v"),
    () => null,
  );
  const [appliedVariant, setAppliedVariant] = useState<string | null>(null);
  if (urlVariant && urlVariant !== appliedVariant) {
    setAppliedVariant(urlVariant);
    const v = variants.find((x) => x.id === urlVariant);
    if (v) {
      setSize(v.size);
      setColor(v.color);
    }
  }
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const selected = variants.find((v) => v.size === size && v.color === color) ?? null;
  const minVariant = variants.reduce((a, b) => (b.price < a.price ? b : a), variants[0]);
  const shown = selected ?? minVariant;
  const discount = shown.compareAt ? Math.round((1 - shown.price / shown.compareAt) * 100) : null;
  const available = (s: string | null, c: string | null) =>
    variants.some(
      (v) => (s === null || v.size === s) && (c === null || v.color === c) && v.stock > 0,
    );

  const maxQty = selected ? Math.max(1, selected.stock) : 1;
  const details = [selected?.color, selected?.size && `সাইজ ${selected.size}`]
    .filter(Boolean)
    .join(", ");
  const canBuy = !!selected && selected.stock > 0;

  function add(buyNow: boolean) {
    if (!selected) return;
    startTransition(async () => {
      const res = await addToCart(selected.id, qty);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      // বিজ্ঞাপনের হিসাব — ব্রাউজার আর সার্ভার, একই eventId
      const eventId = newEventId();
      track("AddToCart", {
        eventId,
        value: selected.price * qty,
        items: [{ id: selected.id, name: title, price: selected.price, quantity: qty }],
      });
      void trackServerEvent({
        name: "AddToCart",
        eventId,
        variantId: selected.id,
        quantity: qty,
        url: location.href,
      }).catch(() => {});
      if (buyNow) router.push("/checkout");
      else
        toast.success("কার্টে যোগ হয়েছে", {
          action: { label: "কার্ট দেখুন", onClick: () => router.push("/cart") },
        });
    });
  }

  const message = `আসসালামু আলাইকুম, আমি অর্ডার করতে চাই:\n${title}${details ? ` (${details})` : ""}\nপরিমাণ: ${qty}\nদাম: ${formatBDT(shown.price * qty)}\n${productUrl}`;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Price price={shown.price} compareAt={shown.compareAt} size="lg" />
        {discount ? <DiscountTag percent={discount} /> : null}
      </div>

      {colors.length ? (
        <fieldset>
          <legend className="mb-2 text-sm">
            কালার: <span className="font-medium">{color ?? "বাছাই করুন"}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {colors.map((c) => {
              const ok = available(size, c);
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={color === c}
                  onClick={() => setColor(c)}
                  className={cn(
                    "focus-visible:ring-brand/30 rounded-full border px-4 py-2 text-sm outline-none focus-visible:ring-3",
                    color === c ? "border-brand bg-brand text-brand-ink" : "bg-background",
                    !ok && color !== c && "text-muted-foreground line-through decoration-1",
                  )}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      {sizes.length ? (
        <fieldset>
          <legend className="mb-2 text-sm">
            সাইজ: <span className="font-medium">{size ?? "বাছাই করুন"}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => {
              const ok = available(s, color);
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={size === s}
                  onClick={() => setSize(s)}
                  className={cn(
                    "focus-visible:ring-brand/30 min-w-12 rounded-lg border px-3 py-2 text-sm font-medium outline-none focus-visible:ring-3",
                    size === s ? "border-brand bg-brand text-brand-ink" : "bg-background",
                    !ok && size !== s && "text-muted-foreground line-through decoration-1",
                  )}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <p
        className={cn(
          "text-sm font-medium",
          selected && selected.stock > 0 ? "text-emerald-700" : "text-destructive",
        )}
        role="status"
      >
        {!selected
          ? "এই কম্বিনেশনটি নেই — অন্য সাইজ/কালার বাছাই করুন"
          : selected.stock === 0
            ? "স্টক শেষ"
            : selected.stock <= 5
              ? `মাত্র ${toBnDigits(selected.stock)}টি বাকি`
              : "স্টকে আছে"}
      </p>

      <div className="flex items-center gap-3">
        <span className="text-sm">পরিমাণ</span>
        <div className="flex items-center rounded-full border">
          <button
            type="button"
            aria-label="কমান"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            className="grid size-10 place-items-center"
          >
            <Minus className="size-4" />
          </button>
          <span className="w-8 text-center font-medium" aria-live="polite">
            {qty}
          </span>
          <button
            type="button"
            aria-label="বাড়ান"
            onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
            className="grid size-10 place-items-center"
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={!canBuy || pending}
          onClick={() => add(false)}
          className="border-brand text-brand flex h-12 items-center justify-center gap-2 rounded-full border-2 font-medium disabled:opacity-50"
        >
          <ShoppingBag className="size-4" /> কার্টে যোগ করুন
        </button>
        <button
          type="button"
          disabled={!canBuy || pending}
          onClick={() => add(true)}
          className="bg-brand text-brand-ink h-12 rounded-full font-medium disabled:opacity-50"
        >
          {pending ? "অপেক্ষা করুন..." : "এখনই কিনুন"}
        </button>
      </div>

      {/* অনেক কাস্টমার এখনো মেসেজ/ফোনে অর্ডার দিতে স্বচ্ছন্দ — বিকল্প হিসেবে রাখা */}
      {whatsapp || phone ? (
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span>অথবা</span>
          {whatsapp ? (
            <a
              href={
                canBuy ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}` : undefined
              }
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!canBuy}
              className={cn(
                "font-medium text-[#128C7E] underline-offset-4 hover:underline",
                !canBuy && "pointer-events-none opacity-50",
              )}
            >
              WhatsApp-এ অর্ডার
            </a>
          ) : null}
          {phone ? (
            <a
              href={`tel:${phone}`}
              className="text-foreground flex items-center gap-1 font-medium"
            >
              <Phone className="size-3.5" /> কল করে অর্ডার
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
