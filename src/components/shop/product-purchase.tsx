"use client";

import { imgAt } from "@/lib/image-src";
import { useState, useSyncExternalStore, useTransition } from "react";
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
  label: string | null;
  options: Record<string, string>; // অ্যাট্রিবিউট id → মানের id
  sku: string;
  price: number;
  compareAt: number | null;
  stock: number;
  image: string | null;
};

type Attr = {
  id: string;
  name: string;
  kind: "TEXT" | "COLOR" | "IMAGE";
  values: { id: string; value: string; hex: string | null; image: string | null }[];
};

const noopSubscribe = () => () => {};

/** গ্যালারিকে জানানো — বাছাই করা ভ্যারিয়েন্টের নিজের ছবি দেখাও */
function showImage(url: string | null) {
  if (url) window.dispatchEvent(new CustomEvent("product:image", { detail: url }));
}

export function ProductPurchase({
  title,
  attributes,
  variants,
  whatsapp,
  phone,
  productUrl,
}: {
  title: string;
  attributes: Attr[];
  variants: Variant[];
  whatsapp: string | null;
  phone: string | null;
  productUrl: string;
}) {
  const firstInStock = variants.find((v) => v.stock > 0) ?? variants[0];
  const [picks, setPicks] = useState<Record<string, string>>(firstInStock?.options ?? {});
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
    if (v) setPicks(v.options);
  }
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const matches = (v: Variant, p: Record<string, string>) =>
    attributes.every((a) => !p[a.id] || v.options[a.id] === p[a.id]);
  const complete = attributes.every((a) => picks[a.id]);
  const selected = complete ? (variants.find((v) => matches(v, picks)) ?? null) : null;
  const minVariant = variants.reduce((a, b) => (b.price < a.price ? b : a), variants[0]!);
  const shown = selected ?? minVariant;
  const discount = shown.compareAt ? Math.round((1 - shown.price / shown.compareAt) * 100) : null;
  /** এই মান বাছলে (অন্যগুলো যেমন আছে) স্টকে কিছু আছে কিনা */
  const available = (attrId: string, valueId: string) =>
    variants.some((v) => v.stock > 0 && matches(v, { ...picks, [attrId]: valueId }));

  function pick(attrId: string, valueId: string) {
    const next = { ...picks, [attrId]: valueId };
    // এই কম্বিনেশন না থাকলে — এই মানসহ যেটা আছে (স্টক থাকলে সেটা আগে) সেটায় চলে যাওয়া
    if (!variants.some((v) => matches(v, next))) {
      const withValue = variants.filter((v) => v.options[attrId] === valueId);
      const best = withValue.find((v) => v.stock > 0) ?? withValue[0];
      if (best) {
        setPicks(best.options);
        showImage(best.image);
        return;
      }
    }
    setPicks(next);
    const v = variants.find((x) => matches(x, next) && x.options[attrId] === valueId);
    if (v) showImage(v.image);
  }

  const maxQty = selected ? Math.max(1, selected.stock) : 1;
  const details = selected?.label ?? "";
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

      {attributes.map((a) => {
        const current = a.values.find((v) => v.id === picks[a.id]);
        return (
          <fieldset key={a.id}>
            <legend className="mb-2 text-sm">
              {a.name}: <span className="font-medium">{current?.value ?? "বাছাই করুন"}</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {a.values.map((val) => {
                const on = picks[a.id] === val.id;
                const ok = available(a.id, val.id);
                const off = !ok && !on;
                if (a.kind === "COLOR" && val.hex)
                  return (
                    <button
                      key={val.id}
                      type="button"
                      aria-pressed={on}
                      aria-label={`${val.value}${off ? " — স্টক নেই" : ""}`}
                      title={val.value}
                      onClick={() => pick(a.id, val.id)}
                      className={cn(
                        "focus-visible:ring-brand/30 relative grid size-10 place-items-center rounded-full border-2 outline-none focus-visible:ring-3",
                        on ? "border-brand" : "border-transparent",
                      )}
                    >
                      <span
                        className={cn(
                          "size-7 rounded-full border border-black/15",
                          off && "opacity-40",
                        )}
                        style={{ backgroundColor: val.hex }}
                      />
                      {off ? (
                        <span
                          aria-hidden
                          className="bg-foreground/60 absolute h-px w-8 rotate-45"
                        />
                      ) : null}
                    </button>
                  );
                if (a.kind === "IMAGE" && val.image)
                  return (
                    <button
                      key={val.id}
                      type="button"
                      aria-pressed={on}
                      aria-label={`${val.value}${off ? " — স্টক নেই" : ""}`}
                      title={val.value}
                      onClick={() => pick(a.id, val.id)}
                      className={cn(
                        "focus-visible:ring-brand/30 overflow-hidden rounded-lg border-2 outline-none focus-visible:ring-3",
                        on ? "border-brand" : "border-transparent",
                        off && "opacity-40",
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imgAt(val.image, 240)} alt="" className="size-12 object-cover" />
                    </button>
                  );
                return (
                  <button
                    key={val.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => pick(a.id, val.id)}
                    className={cn(
                      "focus-visible:ring-brand/30 min-w-12 rounded-lg border px-3 py-2 text-sm font-medium outline-none focus-visible:ring-3",
                      on ? "border-brand bg-brand text-brand-ink" : "bg-background",
                      off && "text-muted-foreground line-through decoration-1",
                    )}
                  >
                    {val.value}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}

      <p
        className={cn(
          "text-sm font-medium",
          selected && selected.stock > 0 ? "text-emerald-700" : "text-destructive",
        )}
        role="status"
      >
        {!selected
          ? complete
            ? "এই কম্বিনেশনটি নেই — অন্যটি বাছাই করুন"
            : `${attributes.find((a) => !picks[a.id])?.name ?? ""} বাছাই করুন`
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
                "font-medium text-[#0B6B5F] underline-offset-4 hover:underline", // হোয়াটসঅ্যাপের সবুজ, পড়ার মতো গাঢ়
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
