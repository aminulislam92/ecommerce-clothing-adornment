import { settleFlashSales } from "@/lib/offers";
import { spawn } from "node:child_process";
import { access, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { isDemo } from "@/lib/demo";

// ডেমো সাইটের রাতের রিসেট — ভিজিটরদের বানানো অর্ডার, পণ্য, কাস্টমার মুছে আবার ডেমো ডাটা।
// ক্রন (প্রতি ১৫ মিনিট) ডাকে; রাত ৩টার (ঢাকা) পরে দিনে একবারই চলে।
// যা থাকে: দোকানের সেটিংস (ডেমো অ্যাকাউন্টে বদলানো যায় না), ক্রনের চাবি, আর আপনার নিজের
// স্টাফ/অ্যাডমিন অ্যাকাউন্ট (@demo.com নয়) — সাথে সেটিংসে ব্যবহৃত ছবি।
// ডেমো ডাটা আসে seed.mjs থেকে (ডিপ্লয়ের সময় অ্যাপের ফোল্ডারে বান্ডেল হয়)।

const RESET_HOUR = 3; // ঢাকা সময়
const KEY = "demoReset";

const dhakaNow = (now: number) => new Date(now + 6 * 3600 * 1000);

/** আজ (ঢাকা) রিসেট হওয়ার কথা কিনা — রাত ৩টা পেরিয়েছে আর আজ এখনো হয়নি */
export async function demoResetDue(now = Date.now()) {
  if (!isDemo()) return false;
  const d = dhakaNow(now);
  if (d.getUTCHours() < RESET_HOUR) return false;
  const today = d.toISOString().slice(0, 10);
  const row = await prisma.setting.findUnique({ where: { key: KEY } });
  return ((row?.value ?? {}) as { date?: string }).date !== today;
}

function runSeed(): Promise<{ ok: boolean; out: string }> {
  const file = path.join(/* turbopackIgnore: true */ process.cwd(), "seed.mjs");
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [file], { env: process.env, cwd: process.cwd() });
    let out = "";
    child.stdout.on("data", (b) => (out += b));
    child.stderr.on("data", (b) => (out += b));
    const timer = setTimeout(() => child.kill("SIGKILL"), 5 * 60 * 1000);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, out: out.slice(-500) });
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ ok: false, out: e.message });
    });
  });
}

/** সেটিংসে না থাকা আপলোড মুছে — ডেমো ছবি (uploads/demo) থাকে */
async function cleanUploads(keepText: string) {
  const dir = path.resolve(
    /* turbopackIgnore: true */ process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"),
  );
  let removed = 0;
  const walk = async (rel: string) => {
    let entries;
    try {
      entries = await readdir(path.join(/* turbopackIgnore: true */ dir, rel), {
        withFileTypes: true,
      });
    } catch {
      return;
    }
    for (const e of entries) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (!rel && e.name === "demo") continue;
      if (e.isDirectory()) await walk(r);
      else if (!keepText.includes(`/uploads/${r}`)) {
        await rm(path.join(/* turbopackIgnore: true */ dir, r), { force: true });
        removed++;
      }
    }
  };
  await walk("");
  return removed;
}

export async function resetDemo(opts: { force?: boolean } = {}) {
  if (!isDemo()) return { ok: false, skipped: "DEMO_MODE নয়" };
  if (!opts.force && !(await demoResetDue())) return { ok: true, skipped: "আজ হয়ে গেছে" };
  const seedFile = path.join(/* turbopackIgnore: true */ process.cwd(), "seed.mjs");
  try {
    await access(/* turbopackIgnore: true */ seedFile);
  } catch {
    return { ok: false, error: "seed.mjs পাওয়া যায়নি — ডিপ্লয়ের সাথে আসে" };
  }
  const today = dhakaNow(Date.now()).toISOString().slice(0, 10);
  // আগে দিনটা লিখে রাখা — দুটো ক্রন একসাথে এলে দ্বিতীয়টা আর চালাবে না
  const claimed = await prisma.$executeRaw`
    INSERT INTO "Setting"(key, value, "updatedAt") VALUES (${KEY}, jsonb_build_object('date', ${today}::text, 'status', 'running'), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = now()
    WHERE "Setting".value->>'date' IS DISTINCT FROM ${today} OR ${!!opts.force}`;
  if (!claimed) return { ok: true, skipped: "অন্য ক্রন চালাচ্ছে" };

  // যা রাখা হবে
  const settings = await prisma.$queryRaw<{ j: unknown }[]>`
    SELECT coalesce(json_agg(s), '[]'::json) AS j FROM "Setting" s WHERE key NOT LIKE 'page:%'`;
  const users = await prisma.$queryRaw<{ j: unknown }[]>`
    SELECT coalesce(json_agg(u), '[]'::json) AS j FROM "User" u
    WHERE role <> 'CUSTOMER' AND (email IS NULL OR lower(email) NOT LIKE '%@demo.com')`;
  const keepSettings = JSON.stringify(settings[0].j);
  const keepUsers = JSON.stringify(users[0].j);

  const tables = await prisma.$queryRaw<{ t: string }[]>`
    SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$transaction([
    prisma.$executeRawUnsafe(
      `TRUNCATE ${tables.map((r) => `"${r.t.replace(/"/g, "")}"`).join(", ")} RESTART IDENTITY CASCADE`,
    ),
    prisma.$executeRaw`INSERT INTO "Setting" SELECT * FROM json_populate_recordset(NULL::"Setting", ${keepSettings}::json)`,
    prisma.$executeRaw`INSERT INTO "User" SELECT * FROM json_populate_recordset(NULL::"User", ${keepUsers}::json)`,
  ]);
  const removed = await cleanUploads(keepSettings);
  const seed = await runSeed();
  // seed-এর ফ্ল্যাশ সেল এখনই চালু — নইলে প্রথম ভিজিটরের পরে দেখাত
  if (seed.ok) await settleFlashSales().catch(() => {});
  await prisma.setting.update({
    where: { key: KEY },
    data: {
      value: { date: today, status: seed.ok ? "done" : "failed", at: new Date().toISOString() },
    },
  });
  revalidateTag("catalog", { expire: 0 });
  revalidateTag("settings", { expire: 0 });
  if (!seed.ok) console.error("[demo-reset] seed ব্যর্থ", seed.out);
  return { ok: seed.ok, removedUploads: removed, ...(seed.ok ? {} : { error: seed.out }) };
}
