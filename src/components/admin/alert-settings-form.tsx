"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveAlertSettingsAction } from "@/actions/admin/alerts";
import { ALERT_KIND_LABEL, SMS_ALERT_KINDS, type SmsAlertKind } from "@/lib/alert-labels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toggle } from "@/components/admin/integrations-form";

type Values = {
  sms: Record<SmsAlertKind, boolean>;
  dailySummary: boolean;
  stuckDays: string;
  incompleteThreshold: string;
};

export function AlertSettingsForm({
  initial,
}: {
  initial: {
    sms: Record<SmsAlertKind, boolean>;
    dailySummary: boolean;
    stuckDays: number;
    incompleteThreshold: number;
  };
}) {
  const [v, setV] = useState<Values>({
    ...initial,
    stuckDays: String(initial.stuckDays),
    incompleteThreshold: String(initial.incompleteThreshold),
  });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, start] = useTransition();
  return (
    <form
      className="grid max-w-2xl gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveAlertSettingsAction(v);
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            if (r.error) toast.error(r.error);
            return;
          }
          setErrors({});
          toast.success(r.message);
        });
      }}
    >
      <section className="bg-background grid gap-3 rounded-xl border p-4">
        <div>
          <h2 className="font-semibold">মালিকের ফোনে SMS</h2>
          <p className="text-muted-foreground text-sm">
            সব নোটিফিকেশন অ্যাডমিনের ঘণ্টা আইকনে আসে। জরুরিগুলো ফোনেও চাইলে চালু করুন — প্রতিটা SMS-এ টাকা
            কাটে।
          </p>
        </div>
        {SMS_ALERT_KINDS.map((k) => (
          <Toggle
            key={k}
            label={ALERT_KIND_LABEL[k]}
            checked={v.sms[k]}
            onChange={(x) => setV({ ...v, sms: { ...v.sms, [k]: x } })}
          />
        ))}
        <hr />
        <Toggle
          label="রাত ৯টায় দিনের সারাংশ (অর্ডার, ডেলিভারি, ফেরত, স্টক)"
          checked={v.dailySummary}
          onChange={(x) => setV({ ...v, dailySummary: x })}
        />
      </section>

      <section className="bg-background grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">কখন জানাবে</h2>
        <div className="grid gap-1.5">
          <Label htmlFor="al-stuck">কুরিয়ারে কত দিনের বেশি থাকলে</Label>
          <Input
            id="al-stuck"
            inputMode="numeric"
            value={v.stuckDays}
            onChange={(e) => setV({ ...v, stuckDays: e.target.value })}
            aria-invalid={!!errors.stuckDays}
            className="h-10"
          />
          {errors.stuckDays ? (
            <p className="text-destructive text-xs">{errors.stuckDays[0]}</p>
          ) : null}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="al-incomplete">কতগুলো অসম্পূর্ণ অর্ডার জমলে</Label>
          <Input
            id="al-incomplete"
            inputMode="numeric"
            value={v.incompleteThreshold}
            onChange={(e) => setV({ ...v, incompleteThreshold: e.target.value })}
            aria-invalid={!!errors.incompleteThreshold}
            className="h-10"
          />
          {errors.incompleteThreshold ? (
            <p className="text-destructive text-xs">{errors.incompleteThreshold[0]}</p>
          ) : null}
        </div>
        <p className="text-muted-foreground text-xs sm:col-span-2">
          স্টক কমের সীমা প্রতিটা পণ্যের ভ্যারিয়েন্টে আলাদা দেওয়া যায় — না দিলে ৫।
        </p>
      </section>

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "সেভ হচ্ছে…" : "সেভ করুন"}
        </Button>
      </div>
    </form>
  );
}
