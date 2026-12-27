"use client";

import { useRef, useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import { toast } from "sonner";
import { adjustStock, searchStockVariants } from "@/actions/admin/stock";
import type { VariantPick } from "@/lib/variant-search";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const REASONS = [
  ["DAMAGE", "নষ্ট", "ছেঁড়া, দাগ, ভাঙা — বিক্রি করা যাবে না"],
  ["LOSS", "হারানো", "খুঁজে পাওয়া যাচ্ছে না বা চুরি"],
  ["ADJUST", "অন্য সমন্বয়", "যেমন উপহার দেওয়া, ভুল এন্ট্রি ঠিক করা — + বা −"],
] as const;

const n = (v: number) => v.toLocaleString("bn-BD");

export function StockAdjust() {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<VariantPick[]>([]);
  const [picked, setPicked] = useState<VariantPick | null>(null);
  const [reason, setReason] = useState<(typeof REASONS)[number][0]>("DAMAGE");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function onSearch(text: string) {
    setQ(text);
    if (timer.current) clearTimeout(timer.current);
    if (text.trim().length < 2) return setResults([]);
    timer.current = setTimeout(async () => setResults(await searchStockVariants(text)), 250);
  }

  const change = reason === "ADJUST" ? Number(qty) || 0 : -Math.abs(Number(qty) || 0);

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!picked) return toast.error("আগে পণ্য বাছাই করুন");
        start(async () => {
          const r = await adjustStock({ variantId: picked.variantId, reason, quantity: qty, note });
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            if (r.error) toast.error(r.error);
            return;
          }
          toast.success(r.message);
          setPicked({ ...picked, stock: picked.stock + change });
          setQty("");
          setNote("");
          setErrors({});
        });
      }}
    >
      {picked ? (
        <div className="bg-muted/40 flex items-center gap-3 rounded-lg p-3">
          {picked.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picked.image} alt="" className="size-11 rounded object-cover" />
          ) : null}
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium">{picked.title}</p>
            <p className="text-muted-foreground text-xs">
              {picked.label ? `${picked.label} · ` : ""}
              <span className="font-mono">{picked.sku}</span> · এখন স্টক{" "}
              <span className="text-foreground font-medium">{n(picked.stock)}</span>
            </p>
          </div>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label="অন্য পণ্য বাছাই"
            onClick={() => setPicked(null)}
          >
            <X />
          </Button>
        </div>
      ) : (
        <div className="relative">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            aria-label="পণ্য খুঁজুন"
            placeholder="নাম, SKU বা বারকোড"
            value={q}
            onChange={(e) => onSearch(e.target.value)}
            className="h-11 pl-9"
          />
          {results.length ? (
            <ul className="bg-background absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-lg border shadow-lg">
              {results.map((p) => (
                <li key={p.variantId}>
                  <button
                    type="button"
                    onClick={() => {
                      setPicked(p);
                      setResults([]);
                      setQ("");
                    }}
                    className="hover:bg-muted w-full p-2 text-left text-sm"
                  >
                    <span className="block font-medium">{p.title}</span>
                    <span className="text-muted-foreground text-xs">
                      {p.label ? `${p.label} · ` : ""}
                      {p.sku} · স্টক {n(p.stock)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}

      <fieldset className="grid gap-2 sm:grid-cols-3">
        <legend className="mb-1 text-sm font-medium">কারণ</legend>
        {REASONS.map(([k, title, desc]) => (
          <label
            key={k}
            className={cn(
              "flex cursor-pointer gap-2 rounded-lg border p-3 text-sm",
              reason === k && "border-primary bg-primary/5",
            )}
          >
            <input
              type="radio"
              name="adj-reason"
              checked={reason === k}
              onChange={() => setReason(k)}
              className="mt-0.5"
            />
            <span>
              <span className="font-medium">{title}</span>
              <span className="text-muted-foreground block text-xs">{desc}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
        <div className="grid gap-1.5">
          <Label htmlFor="adj-qty">{reason === "ADJUST" ? "কত (+ বা −)" : "কতগুলো"}</Label>
          <Input
            id="adj-qty"
            type="number"
            step={1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            aria-invalid={!!errors.quantity}
            placeholder={reason === "ADJUST" ? "যেমন -2 বা 5" : "যেমন 2"}
            className="h-10"
          />
          {errors.quantity ? (
            <p className="text-destructive text-xs">{errors.quantity[0]}</p>
          ) : null}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="adj-note">নোট{reason === "ADJUST" ? " *" : ""}</Label>
          <Input
            id="adj-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-invalid={!!errors.note}
            placeholder="কী হয়েছিল"
            className="h-10"
          />
          {errors.note ? <p className="text-destructive text-xs">{errors.note[0]}</p> : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || !picked || !qty}>
          {pending ? "সেভ হচ্ছে…" : "স্টক সমন্বয় করুন"}
        </Button>
        {picked && change ? (
          <p className="text-muted-foreground text-sm">
            স্টক {n(picked.stock)} → {n(Math.max(0, picked.stock + change))}
          </p>
        ) : null}
      </div>
    </form>
  );
}
