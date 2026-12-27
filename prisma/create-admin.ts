// প্রোডাকশনে প্রথম অ্যাডমিন বানানো — ডেমো ডাটা ছাড়া।
// সার্ভারে (cPanel Terminal):
//   ADMIN_NAME="সানজিদা" ADMIN_PHONE=01XXXXXXXXX ADMIN_PASSWORD='...' node create-admin.mjs
// একই নম্বরে আবার চালালে পাসওয়ার্ড বদলে যায় ও অ্যাকাউন্ট চালু হয় (পাসওয়ার্ড ভুলে গেলে কাজে লাগে)।
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const name = process.env.ADMIN_NAME?.trim() || "Admin";
const phone = (process.env.ADMIN_PHONE ?? "").replace(/\D/g, "").replace(/^880/, "0");
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase() || null;
const password = process.env.ADMIN_PASSWORD ?? "";

if (!/^01[3-9]\d{8}$/.test(phone)) {
  console.error("❌ ADMIN_PHONE ঠিক নয় — 01XXXXXXXXX লিখুন");
  process.exit(1);
}
if (password.length < 8) {
  console.error("❌ ADMIN_PASSWORD কমপক্ষে ৮ অক্ষর দিন");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("❌ DATABASE_URL নেই");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const passwordHash = await bcrypt.hash(password, 10);
const user = await prisma.user.upsert({
  where: { phone },
  update: { name, role: "ADMIN", passwordHash, isBlocked: false, ...(email ? { email } : {}) },
  create: { name, phone, email, role: "ADMIN", passwordHash },
});
console.log(`✅ অ্যাডমিন তৈরি/হালনাগাদ: ${user.name} (${user.phone}) — এই নম্বর ও পাসওয়ার্ড দিয়ে /login`);
await prisma.$disconnect();
