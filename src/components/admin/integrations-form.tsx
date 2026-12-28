"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Copy, PlugZap } from "lucide-react";
import {
  saveIntegrationSettings,
  sendTestSms,
  sendTestEmail,
  testIntegration,
  type IntegrationsInput,
} from "@/actions/admin/integrations";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export type IntegrationsView = {
  defaultCourier: "steadfast" | "pathao";
  steadfast: {
    apiKeyMask: string;
    secretKeyMask: string;
    ready: boolean;
    webhookUrl: string;
    webhookToken: string;
  };
  pathao: {
    clientId: string;
    clientSecretMask: string;
    username: string;
    passwordMask: string;
    storeId: string;
    sandbox: boolean;
    webhookSecretMask: string;
    ready: boolean;
    webhookUrl: string;
  };
  sms: {
    provider: "none" | "bulksmsbd" | "smsnetbd";
    apiKeyMask: string;
    senderId: string;
    ownerPhone: string;
    notifyOwnerNewOrder: boolean;
    notifyCustomerConfirmed: boolean;
    notifyCustomerShipped: boolean;
    ready: boolean;
  };
  email: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    passwordMask: string;
    fromEmail: string;
    fromName: string;
    ready: boolean;
  };
  sslcommerz: {
    storeId: string;
    storePasswordMask: string;
    live: boolean;
    enabled: boolean;
    ready: boolean;
    ipnUrl: string;
  };
};

type Errors = Record<string, string[] | undefined>;

export function SettingsCard({
  title,
  ready,
  hint,
  children,
  onTest,
}: {
  title: string;
  ready: boolean;
  hint: string;
  children: React.ReactNode;
  onTest: () => void;
}) {
  return (
    <section className="bg-background grid min-w-0 grid-cols-1 gap-4 rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            {title}
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                ready ? "bg-emerald-100 text-emerald-900" : "bg-muted text-muted-foreground",
              )}
            >
              {ready ? "চালু" : "চাবি বসানো নেই"}
            </span>
          </h2>
          <p className="text-muted-foreground text-sm">{hint}</p>
        </div>
        <button
          type="button"
          onClick={onTest}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium"
        >
          <PlugZap className="size-4" /> কানেকশন পরীক্ষা
        </button>
      </div>
      {children}
    </section>
  );
}

export function Secret({
  id,
  label,
  mask,
  value,
  onChange,
}: {
  id: string;
  label: string;
  mask: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <PasswordInput
        id={id}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={mask ? `${mask} (বদলাতে নতুনটা লিখুন)` : "এখানে পেস্ট করুন"}
        className="h-10 font-mono"
      />
    </div>
  );
}

export function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-1">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="bg-shelf flex items-center gap-2 rounded-lg px-2 py-1.5">
        <code className="min-w-0 flex-1 truncate text-xs">{value}</code>
        <button
          type="button"
          aria-label={`${label} কপি`}
          onClick={() =>
            navigator.clipboard.writeText(value).then(() => toast.success("কপি হয়েছে"))
          }
          className="grid size-7 place-items-center rounded border"
        >
          <Copy className="size-3.5" />
        </button>
      </span>
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      {label}
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

export function IntegrationsForm({ view }: { view: IntegrationsView }) {
  const [v, setV] = useState<IntegrationsInput>({
    defaultCourier: view.defaultCourier,
    steadfast: { apiKey: "", secretKey: "" },
    pathao: {
      clientId: view.pathao.clientId,
      clientSecret: "",
      username: view.pathao.username,
      password: "",
      storeId: view.pathao.storeId,
      sandbox: view.pathao.sandbox,
      webhookSecret: "",
    },
    sms: {
      provider: view.sms.provider,
      apiKey: "",
      senderId: view.sms.senderId,
      ownerPhone: view.sms.ownerPhone,
      notifyOwnerNewOrder: view.sms.notifyOwnerNewOrder,
      notifyCustomerConfirmed: view.sms.notifyCustomerConfirmed,
      notifyCustomerShipped: view.sms.notifyCustomerShipped,
    },
    email: {
      host: view.email.host,
      port: view.email.port,
      secure: view.email.secure,
      user: view.email.user,
      password: "",
      fromEmail: view.email.fromEmail,
      fromName: view.email.fromName,
    },
    sslcommerz: {
      storeId: view.sslcommerz.storeId,
      storePassword: "",
      live: view.sslcommerz.live,
      enabled: view.sslcommerz.enabled,
    },
  });
  const [errors, setErrors] = useState<Errors>({});
  const [testPhone, setTestPhone] = useState("");
  const [testEmail, setTestEmail] = useState("");
  const [pending, start] = useTransition();
  const set = <K extends "steadfast" | "pathao" | "sms" | "sslcommerz" | "email">(
    k: K,
    patch: Partial<IntegrationsInput[K]>,
  ) => setV((x) => ({ ...x, [k]: { ...x[k], ...patch } }));

  const run = (
    fn: () => Promise<
      { ok: true; message?: string } | { ok: false; error: string; fieldErrors?: Errors }
    >,
  ) =>
    start(async () => {
      const r = await fn();
      if (r.ok) toast.success(r.message ?? "হয়েছে");
      else {
        if (r.fieldErrors) setErrors(r.fieldErrors);
        toast.error(r.error);
      }
    });

  return (
    <form
      className="grid w-full max-w-2xl min-w-0 grid-cols-1 gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await saveIntegrationSettings(v);
          if (r.ok) {
            setErrors({});
            // গোপন ঘর খালি করে দেওয়া — সেভ হয়ে গেছে, স্ক্রিনে রাখার দরকার নেই
            setV((x) => ({
              ...x,
              steadfast: { apiKey: "", secretKey: "" },
              pathao: { ...x.pathao, clientSecret: "", password: "", webhookSecret: "" },
              sms: { ...x.sms, apiKey: "" },
              email: { ...x.email, password: "" },
              sslcommerz: { ...x.sslcommerz, storePassword: "" },
            }));
          }
          return r;
        });
      }}
    >
      <section className="bg-background grid min-w-0 gap-2 rounded-xl border p-4">
        <h2 className="font-semibold">কোন কুরিয়ারে বুক করবেন</h2>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="ডিফল্ট কুরিয়ার">
          {(
            [
              ["steadfast", "স্টিডফাস্ট"],
              ["pathao", "পাঠাও"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={v.defaultCourier === k}
              onClick={() => setV((x) => ({ ...x, defaultCourier: k }))}
              className={cn(
                "h-10 rounded-lg border text-sm",
                v.defaultCourier === k && "border-primary bg-primary/5 font-medium",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-muted-foreground text-xs">
          অর্ডার তালিকা থেকে একসাথে বুক করলে এই কুরিয়ারে যাবে। অর্ডারের পেজ থেকে যেকোনোটায় বুক করা যায়।
        </p>
      </section>

      <SettingsCard
        title="অনলাইন পেমেন্ট (SSLCommerz)"
        ready={view.sslcommerz.ready}
        hint="বিকাশ, নগদ, রকেট, কার্ড ও ব্যাংক — SSLCommerz মার্চেন্ট অ্যাকাউন্টের Store ID ও Store Password।"
        onTest={() => run(() => testIntegration("sslcommerz"))}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="ssl-id">Store ID</Label>
            <Input
              id="ssl-id"
              autoComplete="off"
              value={v.sslcommerz.storeId}
              onChange={(e) => set("sslcommerz", { storeId: e.target.value })}
              className="h-10 font-mono"
            />
          </div>
          <Secret
            id="ssl-pass"
            label="Store Password"
            mask={view.sslcommerz.storePasswordMask}
            value={v.sslcommerz.storePassword}
            onChange={(x) => set("sslcommerz", { storePassword: x })}
          />
        </div>
        <Toggle
          label="আসল পেমেন্ট (লাইভ) — বন্ধ থাকলে sandbox, টাকা কাটে না"
          checked={v.sslcommerz.live}
          onChange={(x) => set("sslcommerz", { live: x })}
        />
        <Toggle
          label="চেকআউটে অনলাইন পেমেন্ট দেখান"
          checked={v.sslcommerz.enabled}
          onChange={(x) => set("sslcommerz", { enabled: x })}
        />
        <CopyField label="SSLCommerz প্যানেলে IPN URL" value={view.sslcommerz.ipnUrl} />
      </SettingsCard>

      <SettingsCard
        title="স্টিডফাস্ট (Steadfast)"
        ready={view.steadfast.ready}
        hint="Steadfast মার্চেন্ট প্যানেল → API থেকে API Key ও Secret Key।"
        onTest={() => run(() => testIntegration("steadfast"))}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Secret
            id="sf-key"
            label="API Key"
            mask={view.steadfast.apiKeyMask}
            value={v.steadfast.apiKey}
            onChange={(x) => set("steadfast", { apiKey: x })}
          />
          <Secret
            id="sf-secret"
            label="Secret Key"
            mask={view.steadfast.secretKeyMask}
            value={v.steadfast.secretKey}
            onChange={(x) => set("steadfast", { secretKey: x })}
          />
        </div>
        {view.steadfast.webhookToken ? (
          <div className="grid min-w-0 grid-cols-1 gap-2 rounded-lg border border-dashed p-3">
            <p className="text-sm font-medium">
              ডেলিভারি আপডেট নিজে থেকে আনতে Steadfast প্যানেলে Webhook বসান:
            </p>
            <CopyField label="Callback URL" value={view.steadfast.webhookUrl} />
            <CopyField label="Auth Token (Bearer)" value={view.steadfast.webhookToken} />
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">
            চাবি সেভ করলে Webhook-এর ঠিকানা আর টোকেন এখানে দেখাবে।
          </p>
        )}
      </SettingsCard>

      <SettingsCard
        title="পাঠাও (Pathao)"
        ready={view.pathao.ready}
        hint="পাঠাও মার্চেন্ট প্যানেল → Developers API থেকে Client ID/Secret; ইউজারনেম-পাসওয়ার্ড মার্চেন্ট লগইনের।"
        onTest={() => run(() => testIntegration("pathao"))}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="pt-id">Client ID</Label>
            <Input
              id="pt-id"
              value={v.pathao.clientId}
              onChange={(e) => set("pathao", { clientId: e.target.value })}
              className="h-10 font-mono"
            />
          </div>
          <Secret
            id="pt-secret"
            label="Client Secret"
            mask={view.pathao.clientSecretMask}
            value={v.pathao.clientSecret}
            onChange={(x) => set("pathao", { clientSecret: x })}
          />
          <div className="grid gap-2">
            <Label htmlFor="pt-user">ইউজারনেম (ইমেইল)</Label>
            <Input
              id="pt-user"
              autoComplete="off"
              value={v.pathao.username}
              onChange={(e) => set("pathao", { username: e.target.value })}
              className="h-10"
            />
          </div>
          <Secret
            id="pt-pass"
            label="পাসওয়ার্ড"
            mask={view.pathao.passwordMask}
            value={v.pathao.password}
            onChange={(x) => set("pathao", { password: x })}
          />
          <div className="grid gap-2">
            <Label htmlFor="pt-store">স্টোর ID</Label>
            <Input
              id="pt-store"
              inputMode="numeric"
              value={v.pathao.storeId}
              onChange={(e) => set("pathao", { storeId: e.target.value })}
              className="h-10"
              aria-invalid={!!errors["storeId"]}
            />
          </div>
          <Secret
            id="pt-wh"
            label="Webhook Secret (ঐচ্ছিক)"
            mask={view.pathao.webhookSecretMask}
            value={v.pathao.webhookSecret}
            onChange={(x) => set("pathao", { webhookSecret: x })}
          />
        </div>
        <Toggle
          label="টেস্ট মোড (sandbox) — আসল পার্সেল বুক হবে না"
          checked={v.pathao.sandbox}
          onChange={(x) => set("pathao", { sandbox: x })}
        />
        <CopyField label="পাঠাও প্যানেলে Webhook URL" value={view.pathao.webhookUrl} />
      </SettingsCard>

      <SettingsCard
        title="SMS"
        ready={view.sms.ready}
        hint="চাবি না থাকলে SMS শুধু লগে লেখা হয় — কোনো খরচ নেই।"
        onTest={() => run(() => testIntegration("sms"))}
      >
        <div className="grid gap-2">
          <Label htmlFor="sms-provider">প্রোভাইডার</Label>
          <select
            id="sms-provider"
            value={v.sms.provider}
            onChange={(e) => set("sms", { provider: e.target.value as "none" })}
            className="border-input h-10 rounded-lg border bg-transparent px-3 text-sm"
          >
            <option value="none">কোনোটি না (শুধু লগ)</option>
            <option value="bulksmsbd">BulkSMSBD (bulksmsbd.net)</option>
            <option value="smsnetbd">sms.net.bd (Alpha Net)</option>
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Secret
            id="sms-key"
            label="API Key"
            mask={view.sms.apiKeyMask}
            value={v.sms.apiKey}
            onChange={(x) => set("sms", { apiKey: x })}
          />
          <div className="grid gap-2">
            <Label htmlFor="sms-sender">Sender ID</Label>
            <Input
              id="sms-sender"
              value={v.sms.senderId}
              onChange={(e) => set("sms", { senderId: e.target.value })}
              className="h-10"
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="sms-owner">নতুন অর্ডারের খবর যাবে এই নম্বরে</Label>
          <Input
            id="sms-owner"
            type="tel"
            inputMode="tel"
            placeholder="01XXXXXXXXX"
            value={v.sms.ownerPhone}
            onChange={(e) => set("sms", { ownerPhone: e.target.value })}
            className="h-10"
            aria-invalid={!!errors["ownerPhone"]}
          />
        </div>
        <div className="grid gap-3 rounded-lg border p-3">
          <Toggle
            label="ওয়েবসাইটে নতুন অর্ডার এলে আমাকে SMS"
            checked={v.sms.notifyOwnerNewOrder}
            onChange={(x) => set("sms", { notifyOwnerNewOrder: x })}
          />
          <Toggle
            label="অর্ডার কনফার্ম হলে কাস্টমারকে SMS"
            checked={v.sms.notifyCustomerConfirmed}
            onChange={(x) => set("sms", { notifyCustomerConfirmed: x })}
          />
          <Toggle
            label="কুরিয়ারে দিলে কাস্টমারকে ট্র্যাকিংসহ SMS"
            checked={v.sms.notifyCustomerShipped}
            onChange={(x) => set("sms", { notifyCustomerShipped: x })}
          />
        </div>
        <div className="flex gap-2">
          <Input
            aria-label="পরীক্ষার নম্বর"
            type="tel"
            inputMode="tel"
            placeholder="পরীক্ষার জন্য নম্বর"
            value={testPhone}
            onChange={(e) => setTestPhone(e.target.value)}
            className="h-10"
          />
          <button
            type="button"
            disabled={pending || !testPhone}
            onClick={() => run(() => sendTestSms(testPhone))}
            className="h-10 shrink-0 rounded-lg border px-3 text-sm font-medium disabled:opacity-50"
          >
            টেস্ট SMS
          </button>
        </div>
      </SettingsCard>

      <SettingsCard
        title="ইমেইল (SMTP)"
        ready={view.email.ready}
        hint="কাস্টমার ইমেইলে পাসওয়ার্ড রিসেট ও যাচাইয়ের কোড পাবেন। cPanel-এর ইমেইল, Brevo বা Resend — যেকোনোটার SMTP দিন।"
        onTest={() => run(() => testIntegration("email"))}
      >
        <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
          <div className="grid gap-2">
            <Label htmlFor="em-host">SMTP সার্ভার</Label>
            <Input
              id="em-host"
              placeholder="mail.yourshop.com"
              value={v.email.host}
              onChange={(e) => set("email", { host: e.target.value })}
              className="h-10 font-mono"
              aria-invalid={!!errors["host"]}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="em-port">পোর্ট</Label>
            <Input
              id="em-port"
              inputMode="numeric"
              value={String(v.email.port ?? "")}
              onChange={(e) => {
                const port = e.target.value;
                // ৪৬৫ = SSL, ৫৮৭ = STARTTLS — পোর্ট বদলালে নিজে থেকে মেলানো
                set("email", {
                  port,
                  ...(port === "465" ? { secure: true } : port === "587" ? { secure: false } : {}),
                } as never);
              }}
              className="h-10"
              aria-invalid={!!errors["port"]}
            />
          </div>
        </div>
        <Toggle
          label="SSL (পোর্ট ৪৬৫ হলে চালু, ৫৮৭ হলে বন্ধ)"
          checked={v.email.secure}
          onChange={(x) => set("email", { secure: x })}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="em-user">ইউজারনেম</Label>
            <Input
              id="em-user"
              autoComplete="off"
              placeholder="info@yourshop.com"
              value={v.email.user}
              onChange={(e) => set("email", { user: e.target.value })}
              className="h-10"
            />
          </div>
          <Secret
            id="em-pass"
            label="পাসওয়ার্ড"
            mask={view.email.passwordMask}
            value={v.email.password}
            onChange={(x) => set("email", { password: x })}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="em-from">যে ইমেইল থেকে যাবে</Label>
            <Input
              id="em-from"
              type="email"
              placeholder="no-reply@yourshop.com"
              value={v.email.fromEmail}
              onChange={(e) => set("email", { fromEmail: e.target.value })}
              className="h-10"
              aria-invalid={!!errors["fromEmail"]}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="em-name">পাঠানোর নাম</Label>
            <Input
              id="em-name"
              placeholder="দোকানের নাম"
              value={v.email.fromName}
              onChange={(e) => set("email", { fromName: e.target.value })}
              className="h-10"
            />
          </div>
        </div>
        <div className="flex gap-2">
          <Input
            aria-label="পরীক্ষার ইমেইল"
            type="email"
            placeholder="পরীক্ষার জন্য ইমেইল"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            className="h-10"
          />
          <button
            type="button"
            disabled={pending || !testEmail}
            onClick={() => run(() => sendTestEmail(testEmail))}
            className="h-10 shrink-0 rounded-lg border px-3 text-sm font-medium disabled:opacity-50"
          >
            টেস্ট ইমেইল
          </button>
        </div>
        <p className="text-muted-foreground text-xs">
          cPanel: Email Accounts → Connect Devices-এ SMTP সার্ভার আর পোর্ট দেখা যায়। স্প্যামে না যেতে
          cPanel-এর Email Deliverability-তে SPF ও DKIM ঠিক আছে কিনা দেখে নিন।
        </p>
      </SettingsCard>

      {Object.keys(errors).length ? (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {Object.values(errors).flat()[0]}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="bg-primary text-primary-foreground h-12 rounded-lg font-semibold disabled:opacity-60 sm:w-60"
      >
        {pending ? "সেভ হচ্ছে..." : "সেভ করুন"}
      </button>
    </form>
  );
}
