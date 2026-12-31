import { cacheLife, cacheTag } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { regularPrice, unitPrice } from "@/lib/pricing";
import { DEFAULT_PAGES, type PageSlug } from "@/lib/pages";

// স্টোরফ্রন্টের সব ক্যাটালগ ডাটা এখানে — "use cache" দিয়ে সার্ভারে ক্যাশ, ট্যাগ "catalog"।
// অ্যাডমিনে পণ্য/ক্যাটাগরি বদলালে updateTag("catalog") ক্যাশ খালি করে দেয়।
// Decimal ক্লায়েন্টে/ক্যাশে পাঠানো যায় না, তাই সব দাম number-এ রূপান্তর।

export const PRODUCTS_PER_PAGE = 24;

// ───────── টাইপ ─────────

export type SiteInfo = {
  name: string;
  phone: string | null;
  whatsapp: string | null; // 8801XXXXXXXXX
  messenger: string | null; // পেজের ইউজারনেম (পুরনো ডাটায় m.me/<page>)
  primaryColor: string;
  logo: string | null;
  favicon: string | null;
  banner: string | null;
  bannerMobile: string | null;
  bannerLink: string | null;
  address: string | null;
  // পণ্যের ছবিতে জুম: পাশে বড় প্যানেল / ছবির ভেতরেই / বন্ধ
  productZoom: "side" | "inner" | "off";
  deliveryInsideDhaka: number;
  deliverySubDhaka: number; // সাভার, গাজীপুর, নারায়ণগঞ্জ, কেরানীগঞ্জ
  deliveryOutsideDhaka: number;
};

export type ProductCard = {
  id: string;
  slug: string;
  name: string;
  nameBn: string | null;
  price: number;
  maxPrice?: number | null; // ভ্যারিয়েন্টে দাম আলাদা হলে — কার্ডে "৳৫০০–৳৭০০"
  compareAt: number | null;
  discount: number | null; // %
  image: string | null;
  inStock: boolean;
  categoryId: string;
  flashEndsAt?: string | null; // ফ্ল্যাশ সেল চললে কখন শেষ (ISO)
  // কার্ডের কার্ট বোতাম: একটাই ভ্যারিয়েন্ট (স্টকে) হলে সেটা — চাপলেই কার্টে; না হলে সাইজ/রং বাছাই
  quickVariantId?: string | null;
};

export type CategoryNode = {
  id: string;
  name: string;
  nameBn: string | null;
  slug: string;
  image: string | null;
  children: CategoryNode[];
};

export type ProductFilters = {
  category?: string; // slug
  q?: string;
  brand?: string; // slug
  // অ্যাট্রিবিউটের স্লাগ → মান, যেমন { size: "M", color: "Red", fabric: "সুতি" }
  attrs?: Record<string, string>;
  min?: number;
  max?: number;
  inStock?: boolean;
  sort?: "new" | "price_asc" | "price_desc" | "popular";
  page?: number;
};

// ───────── সাইট সেটিংস ─────────

export async function getSite(): Promise<SiteInfo> {
  "use cache";
  cacheTag("settings");
  cacheLife("hours");
  const rows = await prisma.setting.findMany({ where: { key: { in: ["site", "delivery"] } } });
  const site = (rows.find((r) => r.key === "site")?.value ?? {}) as Record<string, unknown>;
  const delivery = (rows.find((r) => r.key === "delivery")?.value ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
  return {
    name: str(site.name) ?? "Demo Shop",
    phone: str(site.phone),
    whatsapp: str(site.whatsapp),
    messenger: str(site.messenger),
    primaryColor: str(site.primaryColor) ?? "#B0174F",
    logo: str(site.logo),
    favicon: str(site.favicon),
    banner: str(site.banner),
    bannerMobile: str(site.bannerMobile),
    bannerLink: str(site.bannerLink),
    address: str(site.address),
    productZoom:
      site.productZoom === "inner" || site.productZoom === "off" ? site.productZoom : "side",
    deliveryInsideDhaka: Number(delivery.insideDhaka ?? 70),
    deliverySubDhaka: Number(delivery.subDhaka ?? 100),
    deliveryOutsideDhaka: Number(delivery.outsideDhaka ?? 130),
  };
}

// ───────── তথ্য পেজ (ডেলিভারি/রিটার্ন নীতি ইত্যাদি) ─────────

export async function getInfoPage(slug: PageSlug) {
  "use cache";
  cacheTag("settings");
  cacheLife("hours");
  const row = await prisma.setting.findUnique({ where: { key: `page:${slug}` } });
  const saved = (row?.value ?? null) as { title?: string; body?: string } | null;
  const def = DEFAULT_PAGES[slug];
  return {
    title: saved?.title?.trim() || def.title,
    body: saved?.body?.trim() || def.body,
    customized: !!saved?.body?.trim(),
  };
}

// ───────── ক্যাটাগরি ─────────

export async function getCategoryTree(): Promise<CategoryNode[]> {
  "use cache";
  cacheTag("catalog");
  cacheLife("hours");
  const rows = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, nameBn: true, slug: true, image: true, parentId: true },
  });
  const build = (parentId: string | null): CategoryNode[] =>
    rows
      .filter((r) => r.parentId === parentId)
      .map((r) => ({
        id: r.id,
        name: r.name,
        nameBn: r.nameBn,
        slug: r.slug,
        image: r.image,
        children: build(r.id),
      }));
  return build(null);
}

function findCategory(
  tree: CategoryNode[],
  slug: string,
): { node: CategoryNode; path: CategoryNode[] } | null {
  for (const node of tree) {
    if (node.slug === slug) return { node, path: [node] };
    const inner = findCategory(node.children, slug);
    if (inner) return { node: inner.node, path: [node, ...inner.path] };
  }
  return null;
}

function descendantIds(node: CategoryNode): string[] {
  return [node.id, ...node.children.flatMap(descendantIds)];
}

export async function getCategoryBySlug(slug: string) {
  const found = findCategory(await getCategoryTree(), slug);
  return found
    ? { ...found.node, path: found.path.map(({ name, nameBn, slug }) => ({ name, nameBn, slug })) }
    : null;
}

// ───────── পণ্য কার্ড ─────────

export const cardSelect = {
  id: true,
  slug: true,
  name: true,
  nameBn: true,
  basePrice: true,
  salePrice: true,
  minPrice: true,
  maxPrice: true,
  totalStock: true,
  categoryId: true,
  flashEndsAt: true,
  images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
  variants: { where: { isActive: true }, select: { id: true, stock: true }, take: 2 },
} satisfies Prisma.ProductSelect;

type CardRow = Prisma.ProductGetPayload<{ select: typeof cardSelect }>;

export function toCard(p: CardRow): ProductCard {
  const price = Number(p.minPrice) || Number(p.salePrice ?? p.basePrice);
  const base = Number(p.basePrice);
  const max = Number(p.maxPrice);
  const range = max > price;
  const compareAt = !range && base > price ? base : null;
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    nameBn: p.nameBn,
    price,
    maxPrice: range ? max : null,
    compareAt,
    discount: compareAt ? Math.round((1 - price / compareAt) * 100) : null,
    image: p.images[0]?.url ?? null,
    inStock: p.totalStock > 0,
    categoryId: p.categoryId,
    flashEndsAt: p.flashEndsAt?.toISOString() ?? null,
    quickVariantId: p.variants.length === 1 && p.variants[0].stock > 0 ? p.variants[0].id : null,
  };
}

export async function getHomeData() {
  "use cache";
  cacheTag("catalog");
  cacheLife("hours");
  const active = { isActive: true } satisfies Prisma.ProductWhereInput;
  const [featured, latest, onSale, flash] = await Promise.all([
    prisma.product.findMany({
      where: { ...active, isFeatured: true },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: cardSelect,
    }),
    prisma.product.findMany({
      where: active,
      orderBy: { createdAt: "desc" },
      take: 10,
      select: cardSelect,
    }),
    prisma.product.findMany({
      where: { ...active, salePrice: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: cardSelect,
    }),
    // ফ্ল্যাশ সেল চলা পণ্য — আগে শেষ হবে যেগুলো, সেগুলো আগে
    prisma.product.findMany({
      where: { ...active, flashSaleId: { not: null } },
      orderBy: [{ flashEndsAt: "asc" }, { totalStock: "desc" }],
      take: 12,
      select: cardSelect,
    }),
  ]);
  // সেল চললে ক্যাশ কম সময় — শেষ হলে দাম তাড়াতাড়ি ফেরে
  if (flash.length) cacheLife("minutes");
  return {
    featured: featured.map(toCard),
    latest: latest.map(toCard),
    onSale: onSale.map(toCard),
    flash: flash.map(toCard),
  };
}

// ক্যাটাগরির ছবি না থাকলে সেই ক্যাটাগরির প্রথম পণ্যের ছবি
export async function getCategoryCovers(): Promise<Record<string, string | null>> {
  "use cache";
  cacheTag("catalog");
  cacheLife("hours");
  const tree = await getCategoryTree();
  const entries = await Promise.all(
    tree.map(async (c) => {
      if (c.image) return [c.slug, c.image] as const;
      const p = await prisma.productImage.findFirst({
        where: { position: 0, product: { isActive: true, categoryId: { in: descendantIds(c) } } },
        orderBy: { product: { isFeatured: "desc" } },
        select: { url: true },
      });
      return [c.slug, p?.url ?? null] as const;
    }),
  );
  return Object.fromEntries(entries);
}

// ───────── তালিকা, ফিল্টার, সার্চ ─────────

async function buildWhere(f: ProductFilters): Promise<Prisma.ProductWhereInput | null> {
  const and: Prisma.ProductWhereInput[] = [{ isActive: true }];
  if (f.category) {
    const found = findCategory(await getCategoryTree(), f.category);
    if (!found) return null;
    and.push({ categoryId: { in: descendantIds(found.node) } });
  }
  if (f.q) {
    const q = f.q.trim().slice(0, 80);
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { nameBn: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { brand: { name: { contains: q, mode: "insensitive" } } },
        { category: { name: { contains: q, mode: "insensitive" } } },
        { variants: { some: { sku: { equals: q.toUpperCase() } } } },
        // ভ্যারিয়েন্টের মান দিয়েও খোঁজা — "লিনেন", "লাল", "XL"
        { variants: { some: { isActive: true, label: { contains: q, mode: "insensitive" } } } },
      ],
    });
  }
  if (f.brand) and.push({ brand: { slug: f.brand } });
  const attrs = Object.entries(f.attrs ?? {});
  if (attrs.length) {
    // সব বাছাই একই ভ্যারিয়েন্টে মিলতে হবে — "লাল আর M" মানে লাল-M ভ্যারিয়েন্টটা আছে
    and.push({
      variants: {
        some: {
          isActive: true,
          ...(f.inStock ? { stock: { gt: 0 } } : {}),
          AND: attrs.map(([slug, value]) => ({
            options: {
              some: {
                value: {
                  value: { equals: value, mode: "insensitive" as const },
                  attribute: { slug },
                },
              },
            },
          })),
        },
      },
    });
  }
  if (f.min !== undefined) and.push({ minPrice: { gte: f.min } });
  if (f.max !== undefined) and.push({ minPrice: { lte: f.max } });
  if (f.inStock) and.push({ totalStock: { gt: 0 } });
  return { AND: and };
}

const ORDER: Record<
  NonNullable<ProductFilters["sort"]>,
  Prisma.ProductOrderByWithRelationInput[]
> = {
  new: [{ createdAt: "desc" }],
  price_asc: [{ minPrice: "asc" }],
  price_desc: [{ minPrice: "desc" }],
  popular: [{ isFeatured: "desc" }, { updatedAt: "desc" }],
};

export async function getProducts(f: ProductFilters) {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  const page = Math.max(1, f.page ?? 1);
  const where = await buildWhere(f);
  if (!where) return { items: [] as ProductCard[], total: 0, page, pages: 1 };
  const [total, rows] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: [...ORDER[f.sort ?? "new"], { id: "asc" }],
      skip: (page - 1) * PRODUCTS_PER_PAGE,
      take: PRODUCTS_PER_PAGE,
      select: cardSelect,
    }),
  ]);
  return {
    items: rows.map(toCard),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PRODUCTS_PER_PAGE)),
  };
}

export type FacetAttribute = {
  slug: string;
  name: string;
  kind: "TEXT" | "COLOR" | "IMAGE";
  values: { value: string; hex: string | null; image: string | null }[];
};

/** সব অ্যাট্রিবিউটের স্লাগ — URL-এর কোন প্যারামিটার ফিল্টার আর কোনটা নয় (fbclid ইত্যাদি) */
export async function getAttributeSlugs(): Promise<string[]> {
  "use cache";
  cacheTag("catalog");
  cacheLife("hours");
  const rows = await prisma.attribute.findMany({ select: { slug: true } });
  return rows.map((r) => r.slug);
}

/** ফিল্টার প্যানেলের বিকল্প: ব্র্যান্ড, অ্যাট্রিবিউট (সাইজ/কালার/কাপড়…), দামের পরিসর — বর্তমান ক্যাটাগরি/সার্চের মধ্যে */
export async function getFacets(scope: { category?: string; q?: string }) {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  const where = await buildWhere(scope);
  if (!where) return { brands: [], attributes: [] as FacetAttribute[], minPrice: 0, maxPrice: 0 };
  const [brands, values, price] = await Promise.all([
    prisma.brand.findMany({
      where: { products: { some: where } },
      orderBy: { name: "asc" },
      select: { name: true, slug: true },
    }),
    // এই তালিকার পণ্যের চালু ভ্যারিয়েন্টে আছে এমন মানগুলো
    prisma.attributeValue.findMany({
      where: { options: { some: { variant: { isActive: true, product: where } } } },
      orderBy: [{ attribute: { position: "asc" } }, { position: "asc" }, { value: "asc" }],
      select: {
        value: true,
        hex: true,
        image: true,
        attribute: { select: { slug: true, name: true, kind: true } },
      },
    }),
    prisma.product.aggregate({ where, _min: { minPrice: true }, _max: { maxPrice: true } }),
  ]);
  const attributes: FacetAttribute[] = [];
  for (const v of values) {
    let a = attributes.find((x) => x.slug === v.attribute.slug);
    if (!a) {
      a = { ...v.attribute, values: [] };
      attributes.push(a);
    }
    a.values.push({ value: v.value, hex: v.hex, image: v.image });
  }
  return {
    brands,
    attributes,
    minPrice: Math.floor(Number(price._min.minPrice ?? 0)),
    maxPrice: Math.ceil(Number(price._max.maxPrice ?? 0)),
  };
}

export async function getSearchSuggestions(q: string) {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  const term = q.trim().slice(0, 60);
  if (term.length < 2) return [];
  const rows = await prisma.product.findMany({
    where: {
      isActive: true,
      OR: [
        { name: { contains: term, mode: "insensitive" } },
        { nameBn: { contains: term, mode: "insensitive" } },
      ],
    },
    orderBy: [{ isFeatured: "desc" }, { updatedAt: "desc" }],
    take: 6,
    select: cardSelect,
  });
  return rows.map(toCard);
}

// ───────── পণ্যের পেজ ─────────

export type ProductDetail = Awaited<ReturnType<typeof getProduct>>;

export async function getProduct(slug: string) {
  "use cache";
  cacheTag("catalog");
  cacheLife("hours");
  const p = await prisma.product.findFirst({
    where: { slug, isActive: true },
    include: {
      images: { orderBy: { position: "asc" }, select: { url: true, alt: true } },
      attributes: {
        orderBy: { position: "asc" },
        select: {
          attribute: { select: { id: true, name: true, slug: true, kind: true } },
        },
      },
      // বন্ধ করা ভ্যারিয়েন্ট দোকানে দেখায় না
      variants: {
        where: { isActive: true },
        orderBy: [{ position: "asc" }, { sku: "asc" }],
        select: {
          id: true,
          size: true,
          color: true,
          label: true,
          sku: true,
          price: true,
          salePrice: true,
          stock: true,
          image: true,
          options: {
            select: {
              attributeId: true,
              value: { select: { id: true, value: true, hex: true, image: true, position: true } },
            },
          },
        },
      },
      brand: { select: { name: true, slug: true } },
      category: { select: { slug: true } },
    },
  });
  if (!p) return null;
  if (p.flashEndsAt) cacheLife("minutes");
  const base = Number(p.basePrice);
  const category = await getCategoryBySlug(p.category.slug);
  // শুধু চালু ভ্যারিয়েন্টে থাকা মানগুলো, মানের ক্রমে
  const attributes = p.attributes.map(({ attribute: a }) => {
    const seen = new Map<
      string,
      { id: string; value: string; hex: string | null; image: string | null; position: number }
    >();
    for (const v of p.variants)
      for (const o of v.options) if (o.attributeId === a.id) seen.set(o.value.id, o.value);
    const values = [...seen.values()]
      .sort((x, y) => x.position - y.position || x.value.localeCompare(y.value))
      .map(({ position: _p, ...v }) => v);
    return { ...a, values };
  });
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    nameBn: p.nameBn,
    description: p.description,
    specs: (Array.isArray(p.specs) ? p.specs : []) as { label: string; value: string }[],
    basePrice: base,
    images: p.images,
    brand: p.brand,
    categoryPath: category?.path ?? [],
    categoryId: p.categoryId,
    flashEndsAt: p.flashEndsAt?.toISOString() ?? null,
    attributes: attributes.filter((a) => a.values.length > 0),
    variants: p.variants.map((v) => {
      const price = unitPrice(v, p);
      const regular = regularPrice(v, p);
      return {
        id: v.id,
        size: v.size,
        color: v.color,
        label: v.label,
        options: Object.fromEntries(v.options.map((o) => [o.attributeId, o.value.id])),
        sku: v.sku,
        price,
        compareAt: regular > price ? regular : null,
        stock: v.stock,
        image: v.image,
      };
    }),
  };
}

export async function getRelated(productId: string, categoryId: string) {
  "use cache";
  cacheTag("catalog");
  cacheLife("hours");
  const rows = await prisma.product.findMany({
    where: { isActive: true, categoryId, NOT: { id: productId } },
    orderBy: [{ totalStock: "desc" }, { updatedAt: "desc" }],
    take: 8,
    select: cardSelect,
  });
  return rows.map(toCard);
}

// ───────── উইশলিস্ট (প্রতি ইউজারের — ক্যাশ নয়) ─────────

export async function getWishlistCards(userId: string): Promise<ProductCard[]> {
  const rows = await prisma.wishlistItem.findMany({
    where: { userId, product: { isActive: true } },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { product: { select: cardSelect } },
  });
  return rows.map((r) => toCard(r.product));
}
