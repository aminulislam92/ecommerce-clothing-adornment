import type { ProductFilters } from "@/lib/catalog";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
const num = (v: string | undefined) => {
  const n = Number(v);
  return v && Number.isFinite(n) && n >= 0 ? n : undefined;
};
const SORTS = ["new", "price_asc", "price_desc", "popular"] as const;
// এগুলো ছাড়া বাকি প্যারামিটার অ্যাট্রিবিউটের ফিল্টার হতে পারে (আসল স্লাগ কিনা পরে মেলানো হয়)
const RESERVED = new Set(["q", "brand", "min", "max", "stock", "sort", "page", "v"]);
const MAX_ATTR_FILTERS = 5;

/** URL-এর ?brand=&size=&min=… থেকে নিরাপদ ফিল্টার অবজেক্ট (ক্যাশ-কি হিসেবেও ব্যবহৃত, তাই স্থির ক্রমে) */
export function parseFilters(sp: SP): Omit<ProductFilters, "category"> {
  const sort = one(sp.sort);
  return {
    q: one(sp.q)?.slice(0, 80),
    brand: one(sp.brand),
    attrs: attrFilters(sp),
    min: num(one(sp.min)),
    max: num(one(sp.max)),
    inStock: one(sp.stock) === "1" || undefined,
    sort: SORTS.includes(sort as (typeof SORTS)[number])
      ? (sort as ProductFilters["sort"])
      : undefined,
    page: Math.max(1, Math.floor(num(one(sp.page)) ?? 1)),
  };
}

function attrFilters(sp: SP): Record<string, string> | undefined {
  const out: [string, string][] = [];
  for (const key of Object.keys(sp).sort()) {
    if (RESERVED.has(key) || !/^[a-z0-9-]{1,60}$/.test(key)) continue;
    const v = one(sp[key])?.slice(0, 60);
    if (v) out.push([key, v]);
    if (out.length >= MAX_ATTR_FILTERS) break;
  }
  return out.length ? Object.fromEntries(out) : undefined;
}

/** আসল অ্যাট্রিবিউট ছাড়া বাকিগুলো (বিজ্ঞাপনের fbclid, utm…) বাদ */
export function keepKnownAttrs<T extends { attrs?: Record<string, string> }>(
  f: T,
  slugs: string[],
): T {
  if (!f.attrs) return f;
  const known = new Set(slugs);
  const attrs = Object.fromEntries(Object.entries(f.attrs).filter(([k]) => known.has(k)));
  return { ...f, attrs: Object.keys(attrs).length ? attrs : undefined };
}

/** বর্তমান ফিল্টার রেখে একটি মান বদলে URL তৈরি */
export function filterHref(
  base: string,
  current: Record<string, unknown>,
  patch: Record<string, string | undefined>,
) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, ...patch })) {
    if (v === undefined || v === null || v === "" || v === false) continue;
    params.set(k === "inStock" ? "stock" : k, v === true ? "1" : String(v));
  }
  params.delete("page");
  if (patch.page) params.set("page", patch.page);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}
