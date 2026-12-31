"use client";

import { imgAt } from "@/lib/image-src";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { formatBDT } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ImageSearchButton } from "@/components/shop/image-search";

type Suggestion = { slug: string; name: string; price: number; image: string | null };

// GET ফর্ম (জাভাস্ক্রিপ্ট ছাড়াও /search-এ যায়) + টাইপের সময় সাজেশন
export function SearchBox({
  className,
  autoFocus,
  lens = false,
}: {
  className?: string;
  autoFocus?: boolean;
  lens?: boolean; // ছবি দিয়ে খোঁজা চালু থাকলে ক্যামেরা বোতাম
}) {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((data: Suggestion[]) => {
          setItems(data);
          setActive(-1);
          setOpen(true);
        })
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const showList = open && q.trim().length >= 2 && items.length > 0;

  return (
    <form
      ref={boxRef}
      action="/search"
      method="get"
      role="search"
      className={cn("relative", className)}
    >
      <label htmlFor={`${listId}-input`} className="sr-only">
        পণ্য খুঁজুন
      </label>
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2" />
      <input
        id={`${listId}-input`}
        name="q"
        type="search"
        value={q}
        autoFocus={autoFocus}
        autoComplete="off"
        placeholder="কী খুঁজছেন? যেমন থ্রি-পিস, জামদানি, ঝুমকা"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(e) => {
          setQ(e.target.value);
          if (e.target.value.trim().length < 2) setOpen(false);
        }}
        onFocus={() => items.length && setOpen(true)}
        onKeyDown={(e) => {
          if (!showList) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, items.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, -1));
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            setOpen(false);
            router.push(`/product/${items[active].slug}`);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={cn(
          "bg-shelf placeholder:text-muted-foreground focus:border-brand/50 focus:bg-background focus:ring-brand/15 h-11 w-full rounded-full border border-transparent pl-10 text-sm outline-none focus:ring-3",
          lens ? "pr-12" : "pr-4",
        )}
      />
      {lens ? (
        <ImageSearchButton className="text-muted-foreground hover:text-brand hover:bg-background absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center rounded-full" />
      ) : null}
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          className="bg-popover absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border shadow-lg"
        >
          {items.map((it, i) => (
            <li key={it.slug} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
              <a
                href={`/product/${it.slug}`}
                className={cn(
                  "hover:bg-shelf flex items-center gap-3 px-3 py-2",
                  i === active && "bg-shelf",
                )}
              >
                <span className="bg-shelf size-11 shrink-0 overflow-hidden rounded-md">
                  {it.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imgAt(it.image, 240)} alt="" className="size-full object-cover" />
                  ) : null}
                </span>
                <span className="line-clamp-1 flex-1 text-sm">{it.name}</span>
                <span className="text-sm font-semibold">{formatBDT(it.price)}</span>
              </a>
            </li>
          ))}
          <li>
            <button
              type="submit"
              className="text-brand hover:bg-shelf w-full border-t px-3 py-2.5 text-left text-sm font-medium"
            >
              &ldquo;{q.trim()}&rdquo;-এর সব ফলাফল দেখুন
            </button>
          </li>
        </ul>
      ) : null}
    </form>
  );
}
