import { settleFlashSales } from "@/lib/offers";
import { connection, NextResponse, type NextRequest } from "next/server";
import { cleanupCustomerNotifications, scanWishlist } from "@/lib/customer-notify";
import { isCronKey } from "@/lib/cron-key";
import { getMarketing } from "@/lib/marketing";
import { cleanupIncomplete, scanAbandonedCarts, sendRecoverySms } from "@/lib/recovery";
import { expireUnpaidOnline } from "@/lib/payment/online";
import { requestOrigin } from "@/lib/request-origin";
import { prisma } from "@/lib/prisma";
import { applyRecurringExpenses } from "@/lib/expenses";
import { scanAlerts } from "@/lib/alerts";
import { demoResetDue, resetDemo } from "@/lib/demo-reset";

// cPanel Cron Jobs প্রতি ১৫ মিনিটে ডাকে:  curl -fsS "https://দোকান/api/cron?key=…"
// চাবি অ্যাডমিন → সেটিংস → মার্কেটিং-এ দেখা যায়।

async function run(req: NextRequest) {
  await connection();
  const key = req.nextUrl.searchParams.get("key") ?? req.headers.get("x-cron-key");
  if (!(await isCronKey(key))) return NextResponse.json({ ok: false }, { status: 401 });
  const origin = process.env.NEXT_PUBLIC_SITE_URL || requestOrigin(req);
  const out: Record<string, unknown> = {};
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try {
      out[name] = await fn();
    } catch (e) {
      console.error(`[cron] ${name}`, e);
      out[name] = "error";
    }
  };
  // ডেমো সাইট: রাত ৩টার পরে দিনে একবার সব আগের মতো
  // হাতে এখনই চাইলে: …/api/cron?key=…&demoReset=now
  const forceReset = req.nextUrl.searchParams.get("demoReset") === "now";
  if (forceReset || (await demoResetDue()))
    await step("demoReset", () => resetDemo({ force: forceReset }));
  // পছন্দের পণ্যের দাম কমা / আবার স্টকে — কাস্টমারের বেলে; পুরনো নোটিফিকেশন মোছা
  // ফ্ল্যাশ সেল আগে — দাম কমলে পছন্দের তালিকার নোটিফিকেশনও যায়
  await step("flashSales", () => settleFlashSales());
  await step("wishlistWatch", () => scanWishlist());
  await step("notifCleanup", () => cleanupCustomerNotifications());
  const m = await getMarketing();
  await step("expiredOnline", () => expireUnpaidOnline());
  await step("abandonedCarts", () => scanAbandonedCarts(m.recovery.delayMinutes));
  await step("recoverySms", () => sendRecoverySms(origin));
  await step("cleanup", () => cleanupIncomplete());
  await step("recurringExpenses", () => applyRecurringExpenses());
  // স্টক কম/শেষ, কুরিয়ারে আটকে, অসম্পূর্ণ জমেছে, ক্রয়ের মাল, সাপ্লায়ারের বাকি, রাতের সারাংশ SMS
  await step("alerts", () => scanAlerts());
  // সার্ভার ইভেন্টের লগ ৬০ দিন
  await step(
    "eventLog",
    async () =>
      (
        await prisma.marketingEventLog.deleteMany({
          where: { createdAt: { lt: new Date(Date.now() - 60 * 864e5) } },
        })
      ).count,
  );
  return NextResponse.json({ ok: true, ...out });
}

export const GET = run;
export const POST = run;
