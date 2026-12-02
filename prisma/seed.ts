import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

async function main() {
  // ডেমো অ্যাডমিন
  await prisma.user.upsert({
    where: { email: "admin@demo.com" },
    update: {},
    create: {
      name: "Demo Admin",
      email: "admin@demo.com",
      phone: "01700000000",
      role: "ADMIN",
      passwordHash: await bcrypt.hash("demo1234", 10),
    },
  });

  // ডেমো স্টাফ (রোল-ভিত্তিক অনুমতি পরীক্ষার জন্য)
  await prisma.user.upsert({
    where: { email: "staff@demo.com" },
    update: {},
    create: {
      name: "Demo Staff",
      email: "staff@demo.com",
      phone: "01700000001",
      role: "STAFF",
      passwordHash: await bcrypt.hash("demo1234", 10),
    },
  });

  // সাইট সেটিংস (white-label)
  await prisma.setting.upsert({
    where: { key: "site" },
    update: {},
    create: {
      key: "site",
      value: { name: "Demo Shop", phone: "01700000000", primaryColor: "#16a34a", logo: null },
    },
  });
  await prisma.setting.upsert({
    where: { key: "delivery" },
    update: {},
    create: { key: "delivery", value: { insideDhaka: 70, outsideDhaka: 130 } },
  });

  // ক্যাটাগরি
  const categories = [
    { name: "Men's Fashion", nameBn: "ছেলেদের পোশাক", slug: "mens-fashion" },
    { name: "Women's Fashion", nameBn: "মেয়েদের পোশাক", slug: "womens-fashion" },
    { name: "Electronics", nameBn: "ইলেকট্রনিক্স", slug: "electronics" },
  ];
  for (const c of categories) {
    await prisma.category.upsert({ where: { slug: c.slug }, update: {}, create: c });
  }

  // নমুনা পণ্য
  const mens = await prisma.category.findUniqueOrThrow({ where: { slug: "mens-fashion" } });
  await prisma.product.upsert({
    where: { slug: "cotton-panjabi-white" },
    update: {},
    create: {
      name: "Cotton Panjabi — White",
      nameBn: "সুতি পাঞ্জাবি — সাদা",
      slug: "cotton-panjabi-white",
      description: "১০০% সুতি কাপড়ের আরামদায়ক পাঞ্জাবি।",
      basePrice: 1450,
      salePrice: 1250,
      isFeatured: true,
      categoryId: mens.id,
      variants: {
        create: [
          { size: "M", sku: "PNJ-WHT-M", stock: 15 },
          { size: "L", sku: "PNJ-WHT-L", stock: 20 },
          { size: "XL", sku: "PNJ-WHT-XL", stock: 10 },
        ],
      },
    },
  });

  console.log("✅ Seed সম্পন্ন — admin@demo.com / staff@demo.com (পাসওয়ার্ড: demo1234)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
