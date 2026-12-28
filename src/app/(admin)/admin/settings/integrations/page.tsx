import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import {
  getIntegrations,
  isPathaoReady,
  isSmsReady,
  isEmailReady,
  isSslczReady,
  isSteadfastReady,
} from "@/lib/integrations";
import { maskSecret } from "@/lib/secrets";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { SettingsTabs } from "@/components/admin/settings-tabs";
import { IntegrationsForm } from "@/components/admin/integrations-form";

export const metadata: Metadata = { title: "পেমেন্ট, কুরিয়ার ও SMS" };

export default function IntegrationsPage() {
  return (
    <>
      <PageHeader
        title="সেটিংস"
        description="অনলাইন পেমেন্ট, কুরিয়ার আর SMS-এর চাবি — চাবিগুলো এনক্রিপ্ট করে রাখা হয়, স্ক্রিনে শুধু শেষের ৪ অক্ষর দেখায়।"
      />
      <SettingsTabs active="integrations" />
      <Suspense fallback={<Skeleton className="h-[800px] max-w-2xl" />}>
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
const SMS_STATUS: Record<string, string> = { SENT: "পাঠানো", FAILED: "ব্যর্থ", LOGGED: "শুধু লগ" };

async function Content() {
  await requirePermission("settings:manage");
  const [i, h, logs] = await Promise.all([
    getIntegrations(),
    headers(),
    prisma.smsLog.findMany({ orderBy: { createdAt: "desc" }, take: 15 }),
  ]);
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ||
    `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  return (
    <div className="grid gap-6">
      <IntegrationsForm
        view={{
          defaultCourier: i.defaultCourier,
          steadfast: {
            apiKeyMask: maskSecret(i.steadfast.apiKey),
            secretKeyMask: maskSecret(i.steadfast.secretKey),
            ready: isSteadfastReady(i),
            webhookUrl: `${origin}/api/webhooks/courier/steadfast`,
            webhookToken: isSteadfastReady(i) ? i.steadfast.webhookToken : "",
          },
          pathao: {
            clientId: i.pathao.clientId,
            clientSecretMask: maskSecret(i.pathao.clientSecret),
            username: i.pathao.username,
            passwordMask: maskSecret(i.pathao.password),
            storeId: i.pathao.storeId,
            sandbox: i.pathao.sandbox,
            webhookSecretMask: maskSecret(i.pathao.webhookSecret),
            ready: isPathaoReady(i),
            webhookUrl: `${origin}/api/webhooks/courier/pathao`,
          },
          sms: {
            provider: i.sms.provider,
            apiKeyMask: maskSecret(i.sms.apiKey),
            senderId: i.sms.senderId,
            ownerPhone: i.sms.ownerPhone,
            notifyOwnerNewOrder: i.sms.notifyOwnerNewOrder,
            notifyCustomerConfirmed: i.sms.notifyCustomerConfirmed,
            notifyCustomerShipped: i.sms.notifyCustomerShipped,
            ready: isSmsReady(i),
          },
          email: {
            host: i.email.host,
            port: i.email.port,
            secure: i.email.secure,
            user: i.email.user,
            passwordMask: maskSecret(i.email.password),
            fromEmail: i.email.fromEmail,
            fromName: i.email.fromName,
            ready: isEmailReady(i),
          },
          sslcommerz: {
            storeId: i.sslcommerz.storeId,
            storePasswordMask: maskSecret(i.sslcommerz.storePassword),
            live: i.sslcommerz.live,
            enabled: i.sslcommerz.enabled,
            ready: isSslczReady(i),
            ipnUrl: `${origin}/api/payment/sslcommerz/ipn`,
          },
        }}
      />
      <section className="bg-background max-w-2xl rounded-xl border p-4">
        <h2 className="font-semibold">সাম্প্রতিক SMS</h2>
        {logs.length === 0 ? (
          <p className="text-muted-foreground mt-2 text-sm">এখনো কোনো SMS যায়নি।</p>
        ) : (
          <ul className="mt-2 divide-y text-sm">
            {logs.map((l) => (
              <li key={l.id} className="grid gap-0.5 py-2">
                <span className="flex items-center gap-2">
                  <span className="font-medium">{l.to}</span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs",
                      l.status === "SENT"
                        ? "bg-emerald-100 text-emerald-900"
                        : l.status === "FAILED"
                          ? "bg-rose-100 text-rose-900"
                          : "bg-muted",
                    )}
                  >
                    {SMS_STATUS[l.status] ?? l.status}
                  </span>
                  <span className="text-muted-foreground ml-auto text-xs">
                    {timeFmt.format(l.createdAt)}
                  </span>
                </span>
                <span className="text-muted-foreground">{l.message}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
