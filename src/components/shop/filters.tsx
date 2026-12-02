"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type Facets = {
  brands: { name: string; slug: string }[];
  sizes: string[];
  colors: string[];
  minPrice: number;
  maxPrice: number;
};
type Current = {
  q?: string;
  brand?: string;
  size?: string;
  color?: string;
  min?: number;
  max?: number;
  inStock?: boolean;
  sort?: string;
};

const SORT_LABELS: Record<string, string> = {
  new: "নতুন আগে",
  popular: "জনপ্রিয়",
  price_asc: "দাম: কম থেকে বেশি",
  price_desc: "দাম: বেশি থেকে কম",
};

function Chip({
  name,
  value,
  checked,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "has-[:focus-visible]:ring-brand/30 cursor-pointer rounded-full border px-3 py-1.5 text-sm has-[:focus-visible]:ring-3",
        checked
          ? "border-brand bg-brand text-brand-ink"
          : "bg-background hover:border-foreground/40",
      )}
    >
      <input type="radio" name={name} value={value} defaultChecked={checked} className="sr-only" />
      {children}
    </label>
  );
}

function FilterForm({
  action,
  current,
  facets,
  onDone,
}: {
  action: string;
  current: Current;
  facets: Facets;
  onDone?: () => void;
}) {
  return (
    <form
      action={action}
      method="get"
      className="grid gap-6"
      onSubmit={(e) => {
        // খালি ঘর URL-এ যাবে না (?color=&brand= এড়াতে)
        for (const el of Array.from(e.currentTarget.elements)) {
          if (
            el instanceof HTMLInputElement &&
            el.name &&
            el.value === "" &&
            (el.type !== "radio" || el.checked)
          )
            el.disabled = true;
        }
        onDone?.();
      }}
    >
      {current.q ? <input type="hidden" name="q" value={current.q} /> : null}
      {current.sort ? <input type="hidden" name="sort" value={current.sort} /> : null}

      {facets.sizes.length ? (
        <fieldset>
          <legend className="mb-2 font-medium">সাইজ</legend>
          <div className="flex flex-wrap gap-2">
            <Chip name="size" value="" checked={!current.size}>
              সব
            </Chip>
            {facets.sizes.map((s) => (
              <Chip key={s} name="size" value={s} checked={current.size === s}>
                {s}
              </Chip>
            ))}
          </div>
        </fieldset>
      ) : null}

      {facets.colors.length ? (
        <fieldset>
          <legend className="mb-2 font-medium">কালার</legend>
          <div className="flex flex-wrap gap-2">
            <Chip name="color" value="" checked={!current.color}>
              সব
            </Chip>
            {facets.colors.map((c) => (
              <Chip key={c} name="color" value={c} checked={current.color === c}>
                {c}
              </Chip>
            ))}
          </div>
        </fieldset>
      ) : null}

      {facets.brands.length ? (
        <fieldset>
          <legend className="mb-2 font-medium">ব্র্যান্ড</legend>
          <div className="flex flex-wrap gap-2">
            <Chip name="brand" value="" checked={!current.brand}>
              সব
            </Chip>
            {facets.brands.map((b) => (
              <Chip key={b.slug} name="brand" value={b.slug} checked={current.brand === b.slug}>
                {b.name}
              </Chip>
            ))}
          </div>
        </fieldset>
      ) : null}

      <fieldset>
        <legend className="mb-2 font-medium">দাম (৳)</legend>
        <div className="flex items-center gap-2">
          <input
            name="min"
            type="number"
            inputMode="numeric"
            min={0}
            aria-label="সর্বনিম্ন দাম"
            placeholder={String(facets.minPrice)}
            defaultValue={current.min}
            className="bg-background focus:ring-brand/20 h-10 w-full rounded-lg border px-3 text-sm outline-none focus:ring-3"
          />
          <span className="text-muted-foreground">–</span>
          <input
            name="max"
            type="number"
            inputMode="numeric"
            min={0}
            aria-label="সর্বোচ্চ দাম"
            placeholder={String(facets.maxPrice)}
            defaultValue={current.max}
            className="bg-background focus:ring-brand/20 h-10 w-full rounded-lg border px-3 text-sm outline-none focus:ring-3"
          />
        </div>
      </fieldset>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="stock"
          value="1"
          defaultChecked={current.inStock}
          className="size-4 accent-[var(--brand)]"
        />
        শুধু স্টকে থাকা পণ্য
      </label>

      <div className="flex gap-2">
        <button
          type="submit"
          className="bg-brand text-brand-ink h-11 flex-1 rounded-full font-medium"
        >
          ফিল্টার করুন
        </button>
        <a
          href={current.q ? `${action}?q=${encodeURIComponent(current.q)}` : action}
          className="grid h-11 place-items-center rounded-full border px-5 text-sm"
        >
          মুছুন
        </a>
      </div>
    </form>
  );
}

// mode="desktop": পাশের প্যানেল · mode="mobile": বাটন + নিচ থেকে খোলা শিট
export function Filters({
  action,
  current,
  facets,
  mode,
}: {
  action: string;
  current: Current;
  facets: Facets;
  mode: "desktop" | "mobile";
}) {
  const [open, setOpen] = useState(false);
  const activeCount = [
    current.brand,
    current.size,
    current.color,
    current.min,
    current.max,
    current.inStock,
  ].filter((v) => v !== undefined && v !== false).length;

  if (mode === "desktop") {
    return (
      <aside className="hidden md:block" aria-label="ফিল্টার">
        <FilterForm action={action} current={current} facets={facets} />
      </aside>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="bg-background flex h-10 items-center gap-2 rounded-full border px-4 text-sm md:hidden"
      >
        <SlidersHorizontal className="size-4" /> ফিল্টার
        {activeCount ? (
          <span className="bg-brand text-brand-ink rounded-full px-1.5 text-xs">{activeCount}</span>
        ) : null}
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>ফিল্টার</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-6">
            <FilterForm
              action={action}
              current={current}
              facets={facets}
              onDone={() => setOpen(false)}
            />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

export function SortSelect({ current }: { current?: string }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="hidden sm:inline">সাজান:</span>
      <select
        name="sort"
        form="sort-form"
        defaultValue={current ?? "new"}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="bg-background focus:ring-brand/20 h-10 rounded-full border px-3 text-sm outline-none focus:ring-3"
      >
        {Object.entries(SORT_LABELS).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
