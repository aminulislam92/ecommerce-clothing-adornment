import type { ProductFilters } from "@/lib/catalog";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
const num = (v: string | undefined) => {
  const n = Number(v);
  return v && Number.isFinite(n) && n >= 0 ? n : undefined;
};
const SORTS = ["new", "price_asc", "price_desc", "popular"] as const;

/** URL-এর ?brand=&size=&min=… থেকে নিরাপদ ফিল্টার অবজেক্ট (ক্যাশ-কি হিসেবেও ব্যবহৃত, তাই স্থির ক্রমে) */
export function parseFilters(sp: SP): Omit<ProductFilters, "category"> {
  const sort = one(sp.sort);
  return {
    q: one(sp.q)?.slice(0, 80),
    brand: one(sp.brand),
    size: one(sp.size),
    color: one(sp.color),
    min: num(one(sp.min)),
    max: num(one(sp.max)),
    inStock: one(sp.stock) === "1" || undefined,
    sort: SORTS.includes(sort as (typeof SORTS)[number])
      ? (sort as ProductFilters["sort"])
      : undefined,
    page: Math.max(1, Math.floor(num(one(sp.page)) ?? 1)),
  };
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
