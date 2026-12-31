import "dotenv/config";
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { BRANDS, CATEGORIES, COLORS, GROUPS, productSvg, rng } from "./demo-catalog";
import { syncLegacyVariants } from "./variant-sync";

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
  let ok = false;
  try {
    await access(full);
    // আগের ছোট (৮০০px) ডেমো ছবি হলে বড় করে আবার — জুমে পরিষ্কার দেখাতে
    ok = ((await sharp(full).metadata()).width ?? 0) >= 1600;
  } catch {}
  if (!ok) {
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
    name: "ডেমো বুটিক",
    phone: "01700000000",
    whatsapp: "8801700000000",
    messenger: "",
    address: "ধানমন্ডি ২৭, ঢাকা ১২০৯ — অনলাইন অর্ডার, সারা দেশে কুরিয়ার",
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
  // ঢাকা থেকে কুরিয়ার: ভেতরে / আশেপাশে (সাভার, গাজীপুর, নারায়ণগঞ্জ, কেরানীগঞ্জ) / বাইরে
  const delivery = await prisma.setting.findUnique({ where: { key: "delivery" } });
  const deliveryValue = {
    insideDhaka: 70,
    subDhaka: 100,
    outsideDhaka: 130,
    ...((delivery?.value ?? {}) as object),
  };
  await prisma.setting.upsert({
    where: { key: "delivery" },
    update: { value: deliveryValue },
    create: { key: "delivery", value: deliveryValue },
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
  for (const [gi, g] of GROUPS.entries()) {
    for (const [i, item] of g.items.entries()) {
      const slug = slugify(`${item.name}-${item.colors[0]}`);
      const rand = rng(slug);
      // দাম ১০-এর গুণিতকে
      const base = Math.round((g.price[0] + rand() * (g.price[1] - g.price[0])) / 10) * 10;
      const onSale = rand() < 0.45;
      const sale = onSale ? Math.round((base * (0.7 + rand() * 0.2)) / 10) * 10 : null;
      const effective = sale ?? base;

      // ক্যাটাগরির ৩ অক্ষর + গ্রুপ নম্বর + আইটেম নম্বর (একই ক্যাটাগরিতে একাধিক গ্রুপ থাকলেও আলাদা), যেমন MAK601
      const code = g.category
        .replace(/[^a-z]/g, "")
        .slice(0, 3)
        .toUpperCase();
      const prefix = `${code}${gi + 1}${String(i + 1).padStart(2, "0")}`;
      const sizes = g.sizes.length ? g.sizes : [null];
      // colorVariants=false: কালার শুধু ছবির জন্য, ভ্যারিয়েন্ট শুধু সাইজে (যেমন সিরাম ৩০/৫০ ml)
      const variantColors: (string | null)[] = g.colorVariants === false ? [null] : item.colors;
      const variants = variantColors.flatMap((color) =>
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
                ?.toUpperCase()
                .replace(/[^A-Z]/g, "")
                .slice(0, 5),
              size?.replace(/[^A-Za-z0-9]/g, ""),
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
          name: item.name,
          nameBn: item.nameBn,
          slug,
          description: g.description,
          specs: [...g.specs, ...(item.specs ?? [])],
          basePrice: base.toFixed(2),
          salePrice: sale?.toFixed(2) ?? null,
          minPrice: effective.toFixed(2),
          totalStock,
          isFeatured: i < 2,
          // গত ৬০ দিনে ছড়ানো তারিখ — "নতুন এসেছে" ও "জনপ্রিয়" সারিতে সব ক্যাটাগরি মিশে থাকে
          createdAt: new Date(Date.now() - Math.floor(rand() * 60 * 24) * 3600_000),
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

  return count;
}

// ডেমো কুপন — চেকআউটে দেখানোর জন্য (আগে থাকলে ব্যবহারের হিসাব ঠিক থাকে)
async function seedCoupons() {
  const coupons = [
    {
      code: "EID10",
      type: "PERCENT" as const,
      value: 10,
      minOrder: 1500,
      maxDiscount: 300,
      isPublic: true,
      note: "ঈদ উপলক্ষে সব পণ্যে",
    },
    { code: "WELCOME100", type: "FIXED" as const, value: 100, minOrder: 1000 },
    {
      code: "FREESHIP",
      type: "FREE_DELIVERY" as const,
      value: 0,
      minOrder: 2500,
      isPublic: true,
      note: "৳২৫০০+ অর্ডারে",
    },
  ];
  for (const c of coupons) {
    await prisma.coupon.upsert({ where: { code: c.code }, create: c, update: {} });
  }
}

// ডেমো ব্যবসার হিসাব — কেনা দাম, সাপ্লায়ার, একটা ক্রয়, খরচ। আগে থাকলে কিছু বদলায় না।
async function seedBusiness() {
  // কেনা দাম না থাকলে বিক্রি দামের ৫৫–৬৫% (SKU ধরে একই থাকে) — লাভ-ক্ষতি আর স্টকের দাম দেখা যায়
  const noCost = await prisma.productVariant.findMany({
    where: { costPrice: null },
    select: {
      id: true,
      sku: true,
      price: true,
      salePrice: true,
      product: { select: { basePrice: true, salePrice: true } },
    },
  });
  for (const v of noCost) {
    const price = Number(v.salePrice ?? v.price ?? v.product.salePrice ?? v.product.basePrice);
    const cost = Math.round((price * (0.55 + rng(v.sku)() * 0.1)) / 10) * 10;
    await prisma.productVariant.update({
      where: { id: v.id },
      data: { costPrice: cost.toFixed(2) },
    });
  }

  if (await prisma.supplier.count()) return;
  // ডেমোর শুরুতে যেগুলো কম/শেষ, সেগুলোর নোটিফিকেশন একসাথে নয় — নতুন করে নামলে আসবে
  await prisma.$executeRaw`UPDATE "ProductVariant" SET "stockAlert" = CASE
    WHEN stock <= 0 THEN 2 WHEN stock <= COALESCE("lowStockAt", 5) THEN 1 ELSE 0 END`;
  const [s1] = await Promise.all([
    prisma.supplier.create({
      data: {
        name: "রহমান টেক্সটাইল",
        phone: "01711000001",
        address: "ইসলামপুর, ঢাকা",
        note: "থ্রি-পিস ও শাড়ি",
      },
    }),
    prisma.supplier.create({
      data: { name: "নিউ মার্কেট জুয়েলারি", phone: "01811000002", address: "নিউ মার্কেট, ঢাকা" },
    }),
  ]);
  const picks = await prisma.productVariant.findMany({
    where: { isActive: true, costPrice: { not: null } },
    orderBy: { stock: "asc" },
    take: 3,
    select: {
      id: true,
      sku: true,
      label: true,
      costPrice: true,
      product: { select: { name: true } },
    },
  });
  if (picks.length) {
    const items = picks.map((v) => ({
      variantId: v.id,
      title: v.product.name,
      label: v.label,
      sku: v.sku,
      quantity: 20,
      unitCost: v.costPrice!,
    }));
    const subtotal = items.reduce((a, i) => a + Number(i.unitCost) * i.quantity, 0);
    await prisma.purchase.create({
      data: {
        number: "PO-DEMO-0001",
        supplierId: s1.id,
        status: "ORDERED",
        orderedAt: new Date(),
        expectedAt: new Date(Date.now() + 3 * 864e5),
        subtotal: subtotal.toFixed(2),
        extraCost: "300.00",
        total: (subtotal + 300).toFixed(2),
        note: "কম স্টকের মাল",
        items: { create: items },
      },
    });
    await prisma.supplierPayment.create({
      data: { supplierId: s1.id, amount: "2000.00", method: "BKASH", note: "অগ্রিম" },
    });
  }

  if (await prisma.expense.count()) return;
  const today = new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const rent = await prisma.recurringExpense.create({
    data: {
      category: "RENT",
      amount: "8000.00",
      note: "দোকান ভাড়া",
      dayOfMonth: 1,
      startMonth: month,
    },
  });
  await prisma.expense.createMany({
    data: [
      {
        date: new Date(`${month}-01T00:00:00Z`),
        category: "RENT",
        amount: "8000.00",
        note: "দোকান ভাড়া",
        recurringId: rent.id,
        period: month,
      },
      {
        date: new Date(`${today}T00:00:00Z`),
        category: "ADS",
        amount: "1500.00",
        note: "ফেসবুক বুস্ট",
        campaign: "winter-sale",
      },
      {
        date: new Date(`${today}T00:00:00Z`),
        category: "PACKAGING",
        amount: "600.00",
        note: "পলিব্যাগ ও স্টিকার",
      },
    ],
  });
}

// ডেমোর নমুনা অর্ডার — গত ৩০ দিনের, নানা অবস্থায়; ড্যাশবোর্ড, রিপোর্ট, লাভ-ক্ষতি আর
// কুরিয়ারের হিসাব যেন ফাঁকা না দেখায়। অর্ডার থাকলে কিছুই করে না।
async function seedOrders() {
  if (await prisma.order.count()) return 0;
  const r = rng("demo-orders");
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const variants = await prisma.productVariant.findMany({
    where: { isActive: true, product: { isActive: true } },
    select: {
      id: true,
      price: true,
      salePrice: true,
      costPrice: true,
      size: true,
      color: true,
      product: { select: { name: true, nameBn: true, basePrice: true, salePrice: true } },
    },
    take: 200,
  });
  if (!variants.length) return 0;
  const admin = await prisma.user.findFirst({ where: { email: "admin@demo.com" } });
  const names = [
    "রুমানা আক্তার",
    "সাদিয়া ইসলাম",
    "নুসরাত জাহান",
    "তানজিলা রহমান",
    "ফারহানা হক",
    "মারিয়া সুলতানা",
    "জান্নাতুল ফেরদৌস",
    "শারমিন সুলতানা",
    "আফসানা মিমি",
    "তাসলিমা বেগম",
    "রাকিব হাসান",
    "মেহেদী হাসান",
    "সুমাইয়া খাতুন",
    "নাদিয়া চৌধুরী",
    "ইশরাত জাহান",
  ];
  const places = [
    {
      zone: "INSIDE_DHAKA",
      district: "ঢাকা",
      districtEn: "Dhaka",
      division: "ঢাকা",
      area: "মিরপুর ১০",
      charge: 70,
    },
    {
      zone: "INSIDE_DHAKA",
      district: "ঢাকা",
      districtEn: "Dhaka",
      division: "ঢাকা",
      area: "ধানমন্ডি",
      charge: 70,
    },
    {
      zone: "SUB_DHAKA",
      district: "গাজীপুর",
      districtEn: "Gazipur",
      division: "ঢাকা",
      area: "টঙ্গী",
      charge: 100,
    },
    {
      zone: "OUTSIDE_DHAKA",
      district: "চট্টগ্রাম",
      districtEn: "Chattogram",
      division: "চট্টগ্রাম",
      area: "আগ্রাবাদ",
      charge: 130,
    },
    {
      zone: "OUTSIDE_DHAKA",
      district: "সিলেট",
      districtEn: "Sylhet",
      division: "সিলেট",
      area: "জিন্দাবাজার",
      charge: 130,
    },
    {
      zone: "OUTSIDE_DHAKA",
      district: "জামালপুর",
      districtEn: "Jamalpur",
      division: "ময়মনসিংহ",
      area: "সদর",
      charge: 130,
    },
  ] as const;
  // অবস্থা, কতজন — বাকিগুলো ডেলিভারড
  const plan: string[] = [
    ...Array(6).fill("PENDING"),
    ...Array(4).fill("CONFIRMED"),
    ...Array(2).fill("PROCESSING"),
    ...Array(7).fill("SHIPPED"),
    ...Array(3).fill("CANCELLED"),
    ...Array(2).fill("RETURN_PENDING"),
    ...Array(4).fill("RETURNED"),
    ...Array(32).fill("DELIVERED"),
  ];
  const now = Date.now();
  const day = 864e5;
  const settleBatches: Record<string, { ids: string[]; expected: number }> = {};
  let n = 0;
  for (const status of plan) {
    n++;
    // নতুনগুলো সাম্প্রতিক, ডেলিভারড/ফেরত পুরনো
    const age =
      status === "PENDING" || status === "CONFIRMED" || status === "PROCESSING"
        ? r() * 2
        : status === "SHIPPED"
          ? 1 + r() * (n % 3 === 0 ? 9 : 3)
          : 3 + r() * 27;
    const created = new Date(now - age * day);
    const place = pick(places);
    const lines = Array.from({ length: 1 + Math.floor(r() * 2.2) }, () => {
      const v = pick(variants);
      const price = Number(v.salePrice ?? v.price ?? v.product.salePrice ?? v.product.basePrice);
      return {
        variantId: v.id,
        productName: v.product.nameBn || v.product.name,
        variantInfo: [v.size, v.color].filter(Boolean).join(" / ") || null,
        unitPrice: price.toFixed(2),
        unitCost: v.costPrice,
        quantity: r() < 0.85 ? 1 : 2,
        price,
      };
    });
    const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
    const discount = r() < 0.15 ? Math.round(subtotal * 0.1) : 0;
    const total = subtotal + place.charge - discount;
    const prepaid = r() < 0.12;
    const shipped = ["SHIPPED", "DELIVERED", "RETURN_PENDING", "RETURNED"].includes(status);
    const courier = shipped ? (r() < 0.7 ? "steadfast" : "pathao") : null;
    const shippedAt = shipped ? new Date(created.getTime() + day * (0.3 + r() * 0.7)) : null;
    const deliveredAt =
      status === "DELIVERED" ? new Date(shippedAt!.getTime() + day * (1 + r() * 2)) : null;
    const returningAt =
      status === "RETURN_PENDING" || status === "RETURNED"
        ? new Date(shippedAt!.getTime() + day * (2 + r() * 2))
        : null;
    const returnedAt = status === "RETURNED" ? new Date(returningAt!.getTime() + day * 2) : null;
    const name = pick(names);
    const order = await prisma.order.create({
      data: {
        orderNumber: `ORD-${created.toISOString().slice(2, 10).replace(/-/g, "")}-${String(1000 + n)}`,
        status: status as never,
        paymentMethod: prepaid ? "BKASH" : "COD",
        paymentStatus: prepaid || status === "DELIVERED" ? "PAID" : "UNPAID",
        advancePaid: prepaid ? total.toFixed(2) : "0",
        source: pick(["WEBSITE", "WEBSITE", "WEBSITE", "FACEBOOK", "PHONE", "MESSENGER"] as const),
        deliveryZone: place.zone,
        customerName: name,
        customerPhone: `017${String(Math.floor(r() * 1e8)).padStart(8, "0")}`,
        shippingAddress: {
          division: place.division,
          district: place.district,
          districtEn: place.districtEn,
          area: place.area,
          address: `বাসা ${1 + Math.floor(r() * 90)}, রোড ${1 + Math.floor(r() * 20)}`,
        },
        subtotal: subtotal.toFixed(2),
        deliveryCharge: place.charge.toFixed(2),
        discount: discount.toFixed(2),
        total: total.toFixed(2),
        courierName: courier,
        courierConsignmentId: courier ? `DEMO-${1000 + n}` : null,
        courierTrackingId: courier ? `DM${100000 + n}` : null,
        returnCharge: status === "RETURNED" ? (place.charge >= 130 ? "65.00" : "50.00") : "0",
        shippedAt,
        deliveredAt,
        returningAt,
        returnedAt,
        utmSource: r() < 0.3 ? "facebook" : null,
        utmCampaign: r() < 0.3 ? "winter-sale" : null,
        createdById: admin?.id ?? null,
        createdAt: created,
        items: {
          create: lines.map(({ price: _p, ...l }) => {
            void _p;
            return l;
          }),
        },
        activity: { create: { kind: "CREATED", message: "ডেমো অর্ডার", createdAt: created } },
      },
    });
    // ৫ দিনের বেশি আগে ডেলিভারি হলে কুরিয়ার থেকে টাকা বুঝে নেওয়া — সাম্প্রতিকগুলো পাওনায় থাকে
    if (status === "DELIVERED" && courier && deliveredAt!.getTime() < now - 5 * day) {
      const b = (settleBatches[courier] ??= { ids: [], expected: 0 });
      b.ids.push(order.id);
      b.expected += prepaid ? 0 : total;
    }
  }
  let k = 0;
  for (const [courier, b] of Object.entries(settleBatches)) {
    k++;
    const fees = b.ids.length * 60;
    const s = await prisma.courierSettlement.create({
      data: {
        number: `CS-DEMO-${k}`,
        courier,
        date: new Date(now - 4 * day),
        reference: `INV-${2400 + k}`,
        expected: b.expected.toFixed(2),
        deliveryFee: fees.toFixed(2),
        codFee: Math.round(b.expected * 0.01).toFixed(2),
        received: (b.expected - fees - Math.round(b.expected * 0.01)).toFixed(2),
        method: "BANK",
        createdById: admin?.id ?? null,
      },
    });
    await prisma.order.updateMany({
      where: { id: { in: b.ids } },
      data: { settlementId: s.id, settledAt: new Date(now - 4 * day) },
    });
  }
  return plan.length;
}

// ডেমোতে অফার দেখানোর জন্য — উপরের চলমান অফার বার আর একটা চলতি ফ্ল্যাশ সেল।
// আগে থাকলে বদলায় না (অফার বার মালিকের সেটিংস; সেল চললে নতুন নয়)।
async function seedOffers() {
  const ann = await prisma.setting.findUnique({ where: { key: "announcements" } });
  if (!ann)
    await prisma.setting.create({
      data: {
        key: "announcements",
        value: {
          enabled: true,
          speed: 30,
          bg: "#111827",
          fg: "#ffffff",
          items: [
            {
              id: "demo1",
              text: "ঈদ অফার — ৳১৫০০+ কেনাকাটায় ১০% ছাড়",
              href: "/products",
              code: "EID10",
              startsAt: null,
              endsAt: null,
              isActive: true,
            },
            {
              id: "demo2",
              text: "৳২৫০০+ অর্ডারে ফ্রি ডেলিভারি",
              href: null,
              code: "FREESHIP",
              startsAt: null,
              endsAt: null,
              isActive: true,
            },
            {
              id: "demo3",
              text: "⚡ ফ্ল্যাশ সেল চলছে — দেখুন",
              href: "/",
              code: null,
              startsAt: null,
              endsAt: null,
              isActive: true,
            },
          ],
        },
      },
    });
  const live = await prisma.flashSale.count({
    where: { status: { in: ["SCHEDULED", "STARTING", "ACTIVE"] } },
  });
  if (live) return;
  const products = await prisma.product.findMany({
    where: { isActive: true, salePrice: null, flashSaleId: null, totalStock: { gt: 0 } },
    orderBy: { createdAt: "asc" },
    take: 5,
    select: { id: true },
  });
  if (!products.length) return;
  const admin = await prisma.user.findFirst({ where: { email: "admin@demo.com" } });
  // এখন থেকে ৩ দিন — সময় হলে দোকানের পাতা/ক্রন নিজে চালু করে
  await prisma.flashSale.create({
    data: {
      name: "ডেমো ফ্ল্যাশ সেল",
      startsAt: new Date(),
      endsAt: new Date(Date.now() + 3 * 24 * 3600 * 1000),
      type: "PERCENT",
      value: 15,
      productIds: products.map((p) => p.id),
      createdById: admin?.id ?? null,
    },
  });
}

async function main() {
  await seedUsers();
  await seedSettings();
  await seedCoupons();
  const n = await seedCatalog();
  // ডেমো পণ্যের সাইজ/কালার → অ্যাট্রিবিউট
  await syncLegacyVariants(prisma);
  await seedBusiness();
  const orders = await seedOrders();
  if (orders) console.log(`   ${orders}টি নমুনা অর্ডার`);
  await seedOffers();
  console.log(
    `✅ Seed সম্পন্ন — ${n}টি ডেমো পণ্য · admin@demo.com / staff@demo.com (পাসওয়ার্ড: demo1234) · কুপন EID10, WELCOME100, FREESHIP`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
