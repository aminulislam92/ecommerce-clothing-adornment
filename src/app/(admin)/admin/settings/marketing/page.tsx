import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { getIntegrations, isSmsReady } from "@/lib/integrations";
import {
  getMarketing,
  isGa4ServerReady,
  isMetaServerReady,
  isTiktokServerReady,
} from "@/lib/marketing";
import { getCronKey } from "@/lib/cron-key";
import { maskSecret } from "@/lib/secrets";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { SettingsTabs } from "@/components/admin/settings-tabs";
import { MarketingForm } from "@/components/admin/marketing-form";

export const metadata: Metadata = { title: "মার্কেটিং সেটিংস" };

export default function MarketingSettingsPage() {
  return (
    <>
      <PageHeader
        title="সেটিংস"
        description="ফেসবুক পিক্সেল, গুগল অ্যানালিটিক্স, টিকটক, সোশ্যাল লিংক, ক্যাটালগ আর ফেলে যাওয়া অর্ডারের SMS।"
      />
      <SettingsTabs active="marketing" />
      <Suspense fallback={<Skeleton className="h-[900px] max-w-2xl" />}>
        <Content />
      </Suspense>
    </>
  );
}

const timeFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});
const PLATFORM: Record<string, string> = { meta: "Meta", tiktok: "TikTok", ga4: "GA4" };

async function Content() {
  await requirePermission("settings:manage");
  const [m, i, h, cronKey, logs] = await Promise.all([
    getMarketing(),
    getIntegrations(),
    headers(),
    getCronKey(),
    prisma.marketingEventLog.findMany({ orderBy: { createdAt: "desc" }, take: 12 }),
  ]);
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ||
    `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  return (
    <div className="grid gap-6">
      <MarketingForm
        view={{
          meta: {
            enabled: m.meta.enabled,
            pixelId: m.meta.pixelId,
            capiTokenMask: maskSecret(m.meta.capiToken),
            testEventCode: m.meta.testEventCode,
            purchaseMode: m.meta.purchaseMode,
            domainVerification: m.meta.domainVerification,
            serverReady: isMetaServerReady(m),
          },
          ga4: {
            enabled: m.ga4.enabled,
            measurementId: m.ga4.measurementId,
            apiSecretMask: maskSecret(m.ga4.apiSecret),
            serverReady: isGa4ServerReady(m),
          },
          tiktok: {
            enabled: m.tiktok.enabled,
            pixelId: m.tiktok.pixelId,
            accessTokenMask: maskSecret(m.tiktok.accessToken),
            testEventCode: m.tiktok.testEventCode,
            serverReady: isTiktokServerReady(m),
          },
          social: m.social,
          seo: { ...m.seo, sitemapUrl: `${origin}/sitemap.xml` },
          feed: { enabled: m.feed.enabled, url: `${origin}/feeds/facebook.xml` },
          recovery: { ...m.recovery, smsReady: isSmsReady(i) },
          cron: {
            url: `${origin}/api/cron?key=${cronKey}`,
            command: `curl -fsS "${origin}/api/cron?key=${cronKey}" >/dev/null 2>&1`,
          },
        }}
      />
      <section className="bg-background max-w-2xl rounded-xl border p-4">
        <h2 className="font-semibold">সার্ভার থেকে পাঠানো সাম্প্রতিক ইভেন্ট</h2>
        {logs.length === 0 ? (
          <p className="text-muted-foreground mt-2 text-sm">
            এখনো কোনো ইভেন্ট যায়নি — টোকেন বসিয়ে &ldquo;কানেকশন পরীক্ষা&rdquo; চাপুন।
          </p>
        ) : (
          <ul className="mt-2 divide-y text-sm">
            {logs.map((l) => (
              <li key={l.id} className="grid gap-0.5 py-2">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    {PLATFORM[l.platform] ?? l.platform} · {l.event}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs",
                      l.status === "SENT"
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-rose-100 text-rose-900",
                    )}
                  >
                    {l.status === "SENT" ? "পৌঁছেছে" : "ব্যর্থ"}
                  </span>
                  <span className="text-muted-foreground ml-auto text-xs">
                    {timeFmt.format(l.createdAt)}
                  </span>
                </span>
                {l.status !== "SENT" && l.response ? (
                  <span className="text-muted-foreground line-clamp-2 text-xs">{l.response}</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
