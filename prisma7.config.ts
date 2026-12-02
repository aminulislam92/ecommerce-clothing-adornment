import type { PrismaConfig } from "prisma";

// .env লোড (Node 20.12+ এর বিল্ট-ইন) — সার্ভারে আলাদা প্যাকেজ লাগে না
try {
  process.loadEnvFile();
} catch {
  // .env না থাকলে (যেমন CI/সার্ভার) environment variable থেকেই নেবে
}

export default {
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL!,
  },
} satisfies PrismaConfig;
