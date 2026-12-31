"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveMarketingSettings, sendTestMarketingEvent } from "@/actions/admin/marketing";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { CopyField, Secret, SettingsCard, Toggle } from "@/components/admin/integrations-form";

export type MarketingView = {
  meta: {
    enabled: boolean;
    pixelId: string;
    capiTokenMask: string;
    testEventCode: string;
    purchaseMode: "order" | "delivered";
    domainVerification: string;
    serverReady: boolean;
  };
  ga4: { enabled: boolean; measurementId: string; apiSecretMask: string; serverReady: boolean };
  tiktok: {
    enabled: boolean;
    pixelId: string;
    accessTokenMask: string;
    testEventCode: string;
    serverReady: boolean;
  };
  social: { facebook: string; instagram: string; tiktok: string; youtube: string };
  seo: { googleVerification: string; bingVerification: string; sitemapUrl: string };
  feed: { enabled: boolean; url: string };
  recovery: { smsEnabled: boolean; delayMinutes: number; smsReady: boolean };
  cron: { url: string; command: string };
};

type Errors = Record<string, string[] | undefined>;

function Field({
  id,
  label,
  value,
  onChange,
  error,
  placeholder,
  hint,
  type = "text",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string[];
  placeholder?: string;
  hint?: string;
  type?: string;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className="h-10"
      />
      {error ? (
        <p id={`${id}-err`} className="text-destructive text-xs">
          {error[0]}
        </p>
      ) : hint ? (
        <p className="text-muted-foreground text-xs">{hint}</p>
      ) : null}
    </div>
  );
}

export function MarketingForm({ view }: { view: MarketingView }) {
  const [v, setV] = useState({
    meta: {
      enabled: view.meta.enabled,
      pixelId: view.meta.pixelId,
      capiToken: "",
      testEventCode: view.meta.testEventCode,
      purchaseMode: view.meta.purchaseMode,
      domainVerification: view.meta.domainVerification,
    },
    ga4: { enabled: view.ga4.enabled, measurementId: view.ga4.measurementId, apiSecret: "" },
    tiktok: {
      enabled: view.tiktok.enabled,
      pixelId: view.tiktok.pixelId,
      accessToken: "",
      testEventCode: view.tiktok.testEventCode,
    },
    social: view.social,
    seo: {
      googleVerification: view.seo.googleVerification,
      bingVerification: view.seo.bingVerification,
    },
    feed: { enabled: view.feed.enabled },
    recovery: {
      smsEnabled: view.recovery.smsEnabled,
      delayMinutes: String(view.recovery.delayMinutes),
    },
  });
  const [errors, setErrors] = useState<Errors>({});
  const [pending, start] = useTransition();
  type Group = keyof typeof v;
  const set = <K extends Group>(k: K, patch: Partial<(typeof v)[K]>) =>
    setV((x) => ({ ...x, [k]: { ...x[k], ...patch } }));
  const err = (k: string) => errors[k];

  const test = () =>
    start(async () => {
      const r = await sendTestMarketingEvent();
      if (r.ok) toast.success(r.message ?? "পাঠানো হয়েছে");
      else toast.error(r.error);
    });

  return (
    <form
      className="grid w-full max-w-2xl min-w-0 grid-cols-1 gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveMarketingSettings(v);
          if (r.ok) {
            setErrors({});
            setV((x) => ({
              ...x,
              meta: { ...x.meta, capiToken: "" },
              ga4: { ...x.ga4, apiSecret: "" },
              tiktok: { ...x.tiktok, accessToken: "" },
            }));
            toast.success(r.message ?? "সেভ হয়েছে");
          } else {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
          }
        });
      }}
    >
      <SettingsCard
        title="ফেসবুক (Meta) পিক্সেল"
        ready={view.meta.enabled && !!view.meta.pixelId}
        hint="Events Manager থেকে Pixel ID দিন। Conversions API টোকেন দিলে অ্যাড ব্লকার থাকলেও বিক্রি গোনা হয়।"
        onTest={test}
      >
        <Toggle
          label="পিক্সেল চালু"
          checked={v.meta.enabled}
          onChange={(enabled) => set("meta", { enabled })}
        />
        <Field
          id="meta-pixel"
          label="Pixel ID"
          value={v.meta.pixelId}
          onChange={(pixelId) => set("meta", { pixelId })}
          error={err("meta.pixelId")}
          placeholder="যেমন 123456789012345"
        />
        <Secret
          id="meta-capi"
          label="Conversions API টোকেন"
          mask={view.meta.capiTokenMask}
          value={v.meta.capiToken}
          onChange={(capiToken) => set("meta", { capiToken })}
        />
        <Field
          id="meta-test"
          label="টেস্ট ইভেন্ট কোড (ঐচ্ছিক)"
          value={v.meta.testEventCode}
          onChange={(testEventCode) => set("meta", { testEventCode })}
          placeholder="TEST12345"
          hint="পরীক্ষা শেষে মুছে দিন — নইলে আসল বিক্রিও টেস্টে যাবে।"
        />
        <Field
          id="meta-domain"
          label="ডোমেইন ভেরিফিকেশন কোড (ঐচ্ছিক)"
          value={v.meta.domainVerification}
          onChange={(domainVerification) => set("meta", { domainVerification })}
          error={err("meta.domainVerification")}
          hint="Business Settings → Brand safety → Domains → Meta-tag থেকে শুধু content-এর কোডটা।"
        />
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">
            ক্যাশ অন ডেলিভারিতে বিক্রি (Purchase) কখন গুনবেন
          </legend>
          {(
            [
              ["order", "অর্ডার হলেই", "বিজ্ঞাপন দ্রুত শেখে, কিন্তু ফেরত আসা অর্ডারও বিক্রি গোনে।"],
              [
                "delivered",
                "ডেলিভারি হলে",
                "অর্ডারে Lead যায়, আসল বিক্রি ডেলিভারিতে — বিজ্ঞাপন ভুয়া অর্ডারে কম টাকা খরচ করে।",
              ],
            ] as const
          ).map(([k, title, desc]) => (
            <label
              key={k}
              className={cn(
                "flex cursor-pointer gap-3 rounded-lg border p-3 text-sm",
                v.meta.purchaseMode === k && "border-primary bg-primary/5",
              )}
            >
              <input
                type="radio"
                name="purchaseMode"
                checked={v.meta.purchaseMode === k}
                onChange={() => set("meta", { purchaseMode: k })}
                className="mt-0.5"
              />
              <span>
                <span className="font-medium">{title}</span>
                <span className="text-muted-foreground block">{desc}</span>
              </span>
            </label>
          ))}
          <p className="text-muted-foreground text-xs">
            অনলাইন পেমেন্টে টাকা আসার সাথে সাথেই বিক্রি গোনা হয়। এই সেটিং TikTok আর GA4-এও খাটে।
          </p>
        </fieldset>
      </SettingsCard>

      <SettingsCard
        title="গুগল অ্যানালিটিক্স (GA4)"
        ready={view.ga4.enabled && !!view.ga4.measurementId}
        hint="Admin → Data streams থেকে Measurement ID। API secret দিলে বিক্রি সার্ভার থেকেও যায়।"
        onTest={test}
      >
        <Toggle
          label="GA4 চালু"
          checked={v.ga4.enabled}
          onChange={(enabled) => set("ga4", { enabled })}
        />
        <Field
          id="ga4-id"
          label="Measurement ID"
          value={v.ga4.measurementId}
          onChange={(measurementId) => set("ga4", { measurementId: measurementId.toUpperCase() })}
          error={err("ga4.measurementId")}
          placeholder="G-XXXXXXXXXX"
        />
        <Secret
          id="ga4-secret"
          label="Measurement Protocol API secret"
          mask={view.ga4.apiSecretMask}
          value={v.ga4.apiSecret}
          onChange={(apiSecret) => set("ga4", { apiSecret })}
        />
      </SettingsCard>

      <SettingsCard
        title="টিকটক পিক্সেল"
        ready={view.tiktok.enabled && !!view.tiktok.pixelId}
        hint="TikTok Ads Manager → Events → Web events থেকে Pixel ID আর Events API টোকেন।"
        onTest={test}
      >
        <Toggle
          label="টিকটক পিক্সেল চালু"
          checked={v.tiktok.enabled}
          onChange={(enabled) => set("tiktok", { enabled })}
        />
        <Field
          id="tt-pixel"
          label="Pixel ID"
          value={v.tiktok.pixelId}
          onChange={(pixelId) => set("tiktok", { pixelId: pixelId.toUpperCase() })}
          error={err("tiktok.pixelId")}
        />
        <Secret
          id="tt-token"
          label="Events API টোকেন"
          mask={view.tiktok.accessTokenMask}
          value={v.tiktok.accessToken}
          onChange={(accessToken) => set("tiktok", { accessToken })}
        />
        <Field
          id="tt-test"
          label="টেস্ট ইভেন্ট কোড (ঐচ্ছিক)"
          value={v.tiktok.testEventCode}
          onChange={(testEventCode) => set("tiktok", { testEventCode })}
        />
      </SettingsCard>

      <section className="bg-background grid min-w-0 gap-4 rounded-xl border p-4">
        <div>
          <h2 className="font-semibold">ফেসবুক পেজ ও সোশ্যাল লিংক</h2>
          <p className="text-muted-foreground text-sm">
            ফুটারে আইকন হয়ে দেখায়। মেসেঞ্জার বাটন দোকানের সেটিংসের পেজ লিংক থেকে আসে।
          </p>
        </div>
        {(
          [
            ["facebook", "ফেসবুক পেজ", "https://www.facebook.com/…"],
            ["instagram", "ইনস্টাগ্রাম", "https://www.instagram.com/…"],
            ["tiktok", "টিকটক", "https://www.tiktok.com/@…"],
            ["youtube", "ইউটিউব", "https://www.youtube.com/@…"],
          ] as const
        ).map(([k, label, ph]) => (
          <Field
            key={k}
            id={`social-${k}`}
            label={label}
            type="url"
            value={v.social[k]}
            onChange={(val) => set("social", { [k]: val })}
            error={err(`social.${k}`)}
            placeholder={ph}
          />
        ))}
      </section>

      <section className="bg-background grid min-w-0 gap-4 rounded-xl border p-4">
        <div>
          <h2 className="font-semibold">গুগল সার্চ (Search Console)</h2>
          <p className="text-muted-foreground text-sm">
            search.google.com/search-console → Add property → URL prefix-এ দোকানের ঠিকানা → HTML tag
            বেছে নিন। পুরো ট্যাগ বা শুধু content কোড — যেকোনোটা পেস্ট করুন, সেভ করে Verify চাপুন।
            তারপর Sitemaps-এ নিচের লিংক দিন।
          </p>
        </div>
        <Field
          id="seo-google"
          label="Google যাচাইয়ের কোড"
          value={v.seo.googleVerification}
          onChange={(googleVerification) => set("seo", { googleVerification })}
          error={err("seo.googleVerification")}
          placeholder='<meta name="google-site-verification" content="…" />'
        />
        <Field
          id="seo-bing"
          label="Bing যাচাইয়ের কোড (ঐচ্ছিক)"
          value={v.seo.bingVerification}
          onChange={(bingVerification) => set("seo", { bingVerification })}
          error={err("seo.bingVerification")}
          placeholder='<meta name="msvalidate.01" content="…" />'
        />
        <CopyField label="সাইটম্যাপের লিংক" value={view.seo.sitemapUrl} />
      </section>

      <section className="bg-background grid min-w-0 gap-4 rounded-xl border p-4">
        <div>
          <h2 className="font-semibold">ফেসবুক/ইনস্টাগ্রাম ক্যাটালগ ফিড</h2>
          <p className="text-muted-foreground text-sm">
            Commerce Manager → Catalog → Data sources → Data feed-এ এই লিংক দিন, প্রতিদিন আপডেট বেছে
            নিন। পেজের Shop আর ডাইনামিক বিজ্ঞাপন এখান থেকে পণ্য নেয়।
          </p>
        </div>
        <Toggle
          label="ফিড চালু"
          checked={v.feed.enabled}
          onChange={(enabled) => set("feed", { enabled })}
        />
        <CopyField label="ফিডের লিংক" value={view.feed.url} />
      </section>

      <section className="bg-background grid min-w-0 gap-4 rounded-xl border p-4">
        <div>
          <h2 className="font-semibold">ফেলে যাওয়া অর্ডারের SMS</h2>
          <p className="text-muted-foreground text-sm">
            কেউ নম্বর দিয়ে অর্ডার শেষ না করলে নির্দিষ্ট সময় পরে একবার SMS যায়, সাথে কার্ট ফেরত আনার লিংক।
            প্রতি SMS-এ খরচ হয়, তাই শুরুতে বন্ধ।
          </p>
        </div>
        {!view.recovery.smsReady ? (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
            আগে &ldquo;পেমেন্ট, কুরিয়ার, SMS&rdquo; ট্যাবে SMS-এর চাবি বসান।
          </p>
        ) : null}
        <Toggle
          label="রিকভারি SMS চালু"
          checked={v.recovery.smsEnabled}
          onChange={(smsEnabled) => set("recovery", { smsEnabled })}
        />
        <Field
          id="rec-delay"
          label="কত মিনিট পরে পাঠাবে"
          type="number"
          value={v.recovery.delayMinutes}
          onChange={(delayMinutes) => set("recovery", { delayMinutes })}
          error={err("recovery.delayMinutes")}
          hint="১৫ থেকে ১৪৪০ মিনিট (২৪ ঘণ্টা)। রাত ১০টা থেকে সকাল ৯টার মধ্যে SMS যায় না।"
        />
      </section>

      <section className="bg-background grid min-w-0 gap-3 rounded-xl border p-4">
        <div>
          <h2 className="font-semibold">স্বয়ংক্রিয় কাজ (cPanel ক্রন)</h2>
          <p className="text-muted-foreground text-sm">
            রিকভারি SMS, না-পরিশোধিত অনলাইন অর্ডার বাতিল আর পুরনো তালিকা পরিষ্কার — cPanel → Cron
            Jobs-এ প্রতি ১৫ মিনিটে (*/15 * * * *) এই কমান্ড বসান।
          </p>
        </div>
        <CopyField label="ক্রন কমান্ড" value={view.cron.command} />
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="bg-primary text-primary-foreground h-10 rounded-lg px-5 text-sm font-medium disabled:opacity-60"
        >
          {pending ? "সেভ হচ্ছে…" : "সেভ করুন"}
        </button>
      </div>
    </form>
  );
}
