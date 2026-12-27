import { randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

// cPanel ক্রন যে চাবি দিয়ে /api/cron ডাকে — প্রথমবার নিজেই তৈরি হয়, আলাদা সিক্রেট বসাতে হয় না
export async function getCronKey(): Promise<string> {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  const row = await prisma.setting.findUnique({ where: { key: "cron" } });
  const v = (row?.value ?? {}) as { key?: string };
  if (v.key) return v.key;
  const key = randomBytes(24).toString("base64url");
  await prisma.setting.upsert({
    where: { key: "cron" },
    update: {},
    create: { key: "cron", value: { key } },
  });
  // দুই রিকোয়েস্ট একসাথে এলে যেটা আগে বসেছে সেটাই
  const again = await prisma.setting.findUnique({ where: { key: "cron" } });
  return ((again?.value ?? {}) as { key?: string }).key ?? key;
}

export async function isCronKey(given: string | null): Promise<boolean> {
  if (!given) return false;
  const want = Buffer.from(await getCronKey());
  const got = Buffer.from(given);
  return want.length === got.length && timingSafeEqual(want, got);
}
