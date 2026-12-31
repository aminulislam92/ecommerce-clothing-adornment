"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  countAudience,
  saveCustomerNotifySettingsAction,
  sendBroadcast,
} from "@/actions/admin/notifications";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Audience = "ALL" | "BUYERS" | "WISHLIST";
const AUDIENCES: { v: Audience; label: string; hint: string }[] = [
  { v: "ALL", label: "সব কাস্টমার", hint: "যাদের অ্যাকাউন্ট আছে" },
  { v: "BUYERS", label: "যারা কিনেছেন", hint: "অন্তত একটা অর্ডার" },
  { v: "WISHLIST", label: "পণ্য পছন্দে রেখেছেন", hint: "নির্দিষ্ট একটা পণ্য" },
];

const Err = ({ e }: { e?: string[] }) =>
  e?.length ? <p className="text-destructive text-sm">{e[0]}</p> : null;

export function BroadcastForm({
  products,
}: {
  products: { id: string; name: string; count: number }[];
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [href, setHref] = useState("");
  const [audience, setAudience] = useState<Audience>("ALL");
  const [productId, setProductId] = useState("");
  const [sms, setSms] = useState(false);
  const [count, setCount] = useState<{ customers: number; withPhone: number } | null>(null);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    countAudience(audience, productId || null)
      .then((c) => live && setCount(c))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [audience, productId]);

  const submit = () =>
    start(async () => {
      const people = count?.customers ?? 0;
      const ask = `${people.toLocaleString("bn-BD")} জন কাস্টমারকে পাঠাবেন${sms ? `, সাথে ${(count?.withPhone ?? 0).toLocaleString("bn-BD")}টি SMS` : ""}? পাঠানোর পরে ফেরানো যায় না।`;
      if (!window.confirm(ask)) return;
      const r = await sendBroadcast({
        title,
        body,
        href,
        audience,
        productId: productId || null,
        sms,
      });
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        toast.error(r.error);
        return;
      }
      setErrors({});
      setTitle("");
      setBody("");
      setHref("");
      setSms(false);
      toast.success(r.message);
    });

  return (
    <form
      aria-labelledby="bc-title"
      className="bg-background grid gap-4 rounded-xl border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <h2 id="bc-title" className="font-semibold">
        অফার বা খবর পাঠান
      </h2>
      <div className="grid gap-2">
        <Label htmlFor="bc-head">শিরোনাম</Label>
        <Input
          id="bc-head"
          value={title}
          maxLength={70}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="যেমন: ঈদ অফার — সব শাড়িতে ২০% ছাড়"
          aria-invalid={!!errors.title}
        />
        <Err e={errors.title} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="bc-body">বিস্তারিত</Label>
        <Textarea
          id="bc-body"
          value={body}
          maxLength={240}
          onChange={(e) => setBody(e.target.value)}
          placeholder="যেমন: শুক্রবার পর্যন্ত, কুপন EID20"
          aria-invalid={!!errors.body}
        />
        <p className="text-muted-foreground text-xs">{body.length.toLocaleString("bn-BD")}/২৪০</p>
        <Err e={errors.body} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="bc-href">চাপলে কোন পাতায় যাবে (ঐচ্ছিক)</Label>
        <Input
          id="bc-href"
          value={href}
          onChange={(e) => setHref(e.target.value)}
          placeholder="/category/sharee"
          aria-invalid={!!errors.href}
        />
        <Err e={errors.href} />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">কাদের পাঠাবেন</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {AUDIENCES.map((a) => (
            <label
              key={a.v}
              className={cn(
                "cursor-pointer rounded-lg border p-3 text-sm",
                audience === a.v && "border-brand bg-brand-soft",
              )}
            >
              <input
                type="radio"
                name="audience"
                value={a.v}
                checked={audience === a.v}
                onChange={() => setAudience(a.v)}
                className="sr-only"
              />
              <span className="block font-medium">{a.label}</span>
              <span className="text-muted-foreground block text-xs">{a.hint}</span>
            </label>
          ))}
        </div>
        {audience === "WISHLIST" ? (
          <div className="grid gap-2">
            <Label htmlFor="bc-product">পণ্য</Label>
            <select
              id="bc-product"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="border-input bg-background h-10 rounded-md border px-3 text-sm"
              aria-invalid={!!errors.productId}
            >
              <option value="">— পণ্য বাছুন —</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.count.toLocaleString("bn-BD")} জন)
                </option>
              ))}
            </select>
            <Err e={errors.productId} />
          </div>
        ) : null}
        <p className="text-sm" data-testid="bc-count">
          {count ? `${count.customers.toLocaleString("bn-BD")} জন কাস্টমার পাবেন` : "গোনা হচ্ছে…"}
          <span className="text-muted-foreground"> (যারা অফার বন্ধ রেখেছেন তারা বাদ)</span>
        </p>
      </fieldset>
      <label className="flex items-start justify-between gap-4">
        <span>
          <span className="block text-sm font-medium">সাথে SMS-ও পাঠান</span>
          <span className="text-muted-foreground block text-sm">
            {count ? `${count.withPhone.toLocaleString("bn-BD")}টি নম্বরে` : ""} — প্রতিটা SMS-এর টাকা
            লাগে (আপনার SMS প্রোভাইডারের রেটে)
          </span>
        </span>
        <Switch checked={sms} onCheckedChange={setSms} aria-label="সাথে SMS-ও পাঠান" />
      </label>
      <Button type="submit" disabled={pending || !count?.customers} className="justify-self-start">
        {pending ? "পাঠানো হচ্ছে…" : "পাঠান"}
      </Button>
    </form>
  );
}

const KIND_LABEL: Record<string, { label: string; hint: string }> = {
  ORDER_STATUS: { label: "অর্ডারের খবর", hint: "কনফার্ম, কুরিয়ারে, ডেলিভারি, বাতিল, ফেরত" },
  PAYMENT: { label: "পেমেন্ট", hint: "টাকা পাওয়া, ব্যর্থ, টাকা ফেরত" },
  PRICE_DROP: { label: "দাম কমেছে", hint: "পছন্দে রাখা পণ্যের" },
  BACK_IN_STOCK: { label: "আবার স্টকে", hint: "পছন্দে রাখা পণ্য" },
};

export function CustomerNotifySettingsForm({
  initial,
  canEdit,
}: {
  initial: Record<string, boolean>;
  canEdit: boolean;
}) {
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <section
      aria-labelledby="cn-settings"
      className="bg-background grid gap-3 rounded-xl border p-4"
    >
      <h2 id="cn-settings" className="font-semibold">
        নিজে থেকে যা যাবে
      </h2>
      {Object.keys(KIND_LABEL).map((k) => (
        <label key={k} className="flex items-start justify-between gap-3">
          <span>
            <span className="block text-sm font-medium">{KIND_LABEL[k].label}</span>
            <span className="text-muted-foreground block text-xs">{KIND_LABEL[k].hint}</span>
          </span>
          <Switch
            checked={v[k]}
            disabled={!canEdit}
            aria-label={KIND_LABEL[k].label}
            onCheckedChange={(on) => setV((s) => ({ ...s, [k]: on }))}
          />
        </label>
      ))}
      <p className="text-muted-foreground text-xs">অ্যাকাউন্টের নিরাপত্তার নোটিফিকেশন সবসময় যায়।</p>
      {canEdit ? (
        <Button
          size="sm"
          variant="outline"
          className="justify-self-start"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await saveCustomerNotifySettingsAction(v);
              if (r.ok) toast.success(r.message);
              else toast.error(r.error);
            })
          }
        >
          সেভ করুন
        </Button>
      ) : null}
    </section>
  );
}
