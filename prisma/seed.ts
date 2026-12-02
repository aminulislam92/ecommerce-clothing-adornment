import "dotenv/config";
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { BRANDS, CATEGORIES, COLORS, GROUPS, productSvg, rng } from "./demo-catalog";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"));
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

async function ensureImage(file: string, svg: string) {
  const full = path.join(UPLOAD_DIR, "demo", file);
  try {
    await access(full);
  } catch {
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, await sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer());
  }
  return `/uploads/demo/${file}`;
}

async function seedUsers() {
  const passwordHash = await bcrypt.hash("demo1234", 10);
  for (const u of [
    { name: "Demo Admin", email: "admin@demo.com", phone: "01700000000", role: "ADMIN" as const },
    { name: "Demo Staff", email: "staff@demo.com", phone: "01700000001", role: "STAFF" as const },
  ]) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash },
    });
  }
}

async function seedSettings() {
  const defaults = {
    name: "Demo Shop",
    phone: "01700000000",
    whatsapp: "8801700000000",
    messenger: "",
    address: "মিরপুর ১০, ঢাকা ১২১৬",
    primaryColor: "#B0174F",
    logo: null,
  };
  const existing = await prisma.setting.findUnique({ where: { key: "site" } });
  const current = (existing?.value ?? {}) as Record<string, unknown>;
  // ক্লায়েন্টের দেওয়া মান রাখা হয়, শুধু অনুপস্থিত ঘর পূরণ; পুরোনো ডিফল্ট সবুজ রং নতুন ডিফল্টে
  const merged = { ...defaults, ...current };
  if (merged.primaryColor === "#16a34a") merged.primaryColor = defaults.primaryColor;
  await prisma.setting.upsert({
    where: { key: "site" },
    update: { value: merged },
    create: { key: "site", value: merged },
  });
  await prisma.setting.upsert({
    where: { key: "delivery" },
    update: {},
    create: { key: "delivery", value: { insideDhaka: 70, outsideDhaka: 130 } },
  });
}

async function seedCatalog() {
  const catId: Record<string, string> = {};
  for (const c of CATEGORIES.filter((c) => !c.parent)) {
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      update: { nameBn: c.nameBn, sortOrder: c.sortOrder },
      create: { name: c.name, nameBn: c.nameBn, slug: c.slug, sortOrder: c.sortOrder },
    });
    catId[c.slug] = row.id;
  }
  for (const c of CATEGORIES.filter((c) => c.parent)) {
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      update: {},
      create: {
        name: c.name,
        nameBn: c.nameBn,
        slug: c.slug,
        sortOrder: c.sortOrder,
        parentId: catId[c.parent!],
      },
    });
    catId[c.slug] = row.id;
  }

  const brandId: Record<string, string> = {};
  for (const b of BRANDS) {
    brandId[b.slug] = (
      await prisma.brand.upsert({ where: { slug: b.slug }, update: {}, create: b })
    ).id;
  }

  let count = 0;
  for (const g of GROUPS) {
    for (const [i, item] of g.items.entries()) {
      const slug = slugify(`${item.name}-${item.colors[0]}`);
      const rand = rng(slug);
      // দাম ১০-এর গুণিতকে
      const base = Math.round((g.price[0] + rand() * (g.price[1] - g.price[0])) / 10) * 10;
      const onSale = rand() < 0.45;
      const sale = onSale ? Math.round((base * (0.7 + rand() * 0.2)) / 10) * 10 : null;
      const effective = sale ?? base;

      const prefix = `${g.category
        .replace(/[^a-z]/g, "")
        .slice(0, 3)
        .toUpperCase()}${i + 1}`; // যেমন PAN1, EAR3
      const sizes = g.sizes.length ? g.sizes : [null];
      const variants = item.colors.flatMap((color) =>
        sizes.map((size) => {
          const r = rand();
          // ~১০% ভ্যারিয়েন্ট স্টক শেষ, কিছু কম স্টক — ডেমোতে সব অবস্থা দেখা যায়
          const stock =
            r < 0.1 ? 0 : r < 0.25 ? 1 + Math.floor(rand() * 4) : 5 + Math.floor(rand() * 40);
          return {
            color,
            size,
            stock,
            sku: [
              prefix,
              color
                .toUpperCase()
                .replace(/[^A-Z]/g, "")
                .slice(0, 5),
              size,
            ]
              .filter(Boolean)
              .join("-"),
          };
        }),
      );
      const totalStock = variants.reduce((s, v) => s + v.stock, 0);

      const images = await Promise.all(
        item.colors.map((color, n) =>
          ensureImage(
            `${slug}-${n + 1}.webp`,
            productSvg(g.shape, COLORS[color] ?? "#888888", `${item.name} — ${color}`),
          ),
        ),
      );

      const product = await prisma.product.upsert({
        where: { slug },
        update: {},
        create: {
          name: item.colors.length > 1 ? item.name : `${item.name} — ${item.colors[0]}`,
          nameBn: item.nameBn,
          slug,
          description: g.description,
          basePrice: base.toFixed(2),
          salePrice: sale?.toFixed(2) ?? null,
          minPrice: effective.toFixed(2),
          totalStock,
          isFeatured: i < 2,
          categoryId: catId[g.category],
          brandId: brandId[g.brand],
          variants: { create: variants },
          images: { create: images.map((url, position) => ({ url, position, alt: item.nameBn })) },
        },
        include: { _count: { select: { images: true } } },
      });
      if (product._count.images === 0) {
        await prisma.productImage.createMany({
          data: images.map((url, position) => ({ url, position, productId: product.id })),
        });
      }
      count++;
    }
  }

  // আগের seed-এর নমুনা পণ্যটি পাঞ্জাবি ক্যাটাগরিতে ও ছবিসহ
  const old = await prisma.product.findUnique({
    where: { slug: "cotton-panjabi-white" },
    include: { _count: { select: { images: true } } },
  });
  if (old) {
    await prisma.product.update({
      where: { id: old.id },
      data: { categoryId: catId["panjabi"], brandId: brandId["deshi-weave"] },
    });
    if (old._count.images === 0) {
      const url = await ensureImage(
        "cotton-panjabi-white-1.webp",
        productSvg("panjabi", COLORS.White, "Cotton Panjabi — White"),
      );
      await prisma.productImage.create({ data: { url, position: 0, productId: old.id } });
    }
  }
  return count;
}

async function main() {
  await seedUsers();
  await seedSettings();
  const n = await seedCatalog();
  console.log(
    `✅ Seed সম্পন্ন — ${n}টি ডেমো পণ্য · admin@demo.com / staff@demo.com (পাসওয়ার্ড: demo1234)`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
