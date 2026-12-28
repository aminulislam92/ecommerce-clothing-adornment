"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { X } from "lucide-react";
import { saveSettings } from "@/actions/admin/settings";
import type { SettingsInput } from "@/validations/settings";
import { Field } from "@/components/auth/field";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ImageUploader } from "@/components/admin/image-uploader";
import { cn } from "@/lib/utils";

// দেশি দোকানের জন্য বাছাই করা কয়েকটি রং — চাইলে নিজের রংও দেওয়া যায়
const PRESETS = [
  { hex: "#B0174F", name: "শাপলা ম্যাজেন্টা" },
  { hex: "#7C1D6F", name: "জামদানি বেগুনি" },
  { hex: "#B4231F", name: "আলতা লাল" },
  { hex: "#0F6E5C", name: "কচি পাতা সবুজ" },
  { hex: "#1E4E8C", name: "নীল" },
  { hex: "#8A5A00", name: "সোনালি বাদামি" },
  { hex: "#1F2937", name: "কাজল কালো" },
];

type Errors = Record<string, string[] | undefined>;

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-background grid gap-4 rounded-xl border p-4">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {hint ? <p className="text-muted-foreground text-sm">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function SettingsForm({ initial }: { initial: Required<SettingsInput> }) {
  const [logo, setLogo] = useState(initial.logo ?? "");
  const [favicon, setFavicon] = useState(initial.favicon ?? "");
  const [banner, setBanner] = useState(initial.banner ?? "");
  const [bannerMobile, setBannerMobile] = useState(initial.bannerMobile ?? "");
  const [color, setColor] = useState(initial.primaryColor);
  const [zoom, setZoom] = useState(initial.productZoom);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();

  function onSubmit(fd: FormData) {
    const s = (k: string) => String(fd.get(k) ?? "");
    const input: SettingsInput = {
      name: s("name"),
      logo,
      favicon,
      banner,
      bannerMobile,
      bannerLink: s("bannerLink"),
      phone: s("phone"),
      whatsapp: s("whatsapp"),
      messenger: s("messenger"),
      address: s("address"),
      primaryColor: color,
      productZoom: zoom,
      insideDhaka: s("insideDhaka"),
      subDhaka: s("subDhaka"),
      outsideDhaka: s("outsideDhaka"),
    };
    startTransition(async () => {
      const res = await saveSettings(input);
      if (res.ok) {
        setErrors({});
        toast.success(res.message);
      } else {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
      }
    });
  }

  return (
    <form
      onSubmit={(e) => {
        // form action নয়: ভুল থাকলে React ফর্ম খালি করে দিত, লেখা হারিয়ে যেত
        e.preventDefault();
        onSubmit(new FormData(e.currentTarget));
      }}
      className="grid max-w-2xl gap-4"
    >
      <Section title="দোকান" hint="কাস্টমার যা দেখবেন — হেডার, ফুটার, ট্যাবের নাম">
        <Field
          label="দোকানের নাম"
          name="name"
          defaultValue={initial.name}
          errors={errors.name}
          required
        />
        <div className="grid gap-2">
          <Label>লোগো (ঐচ্ছিক — না দিলে নাম লেখা থাকবে)</Label>
          <div className="flex flex-wrap items-center gap-3">
            {logo ? (
              <span className="bg-shelf relative inline-flex h-14 items-center rounded-lg border px-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logo} alt="লোগো" className="h-9 w-auto" />
                <button
                  type="button"
                  aria-label="লোগো সরান"
                  onClick={() => setLogo("")}
                  className="bg-background absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border"
                >
                  <X className="size-3.5" />
                </button>
              </span>
            ) : null}
            <ImageUploader label={logo ? "লোগো বদলান" : "লোগো আপলোড"} onUploaded={setLogo} />
          </div>
          {errors.logo ? <p className="text-destructive text-sm">{errors.logo[0]}</p> : null}
        </div>
        <div className="grid gap-2">
          <Label>ট্যাবের আইকন / Favicon (ঐচ্ছিক — বর্গাকার ছবি, না দিলে লোগো)</Label>
          <div className="flex flex-wrap items-center gap-3">
            {favicon ? (
              <span className="bg-shelf relative inline-flex size-14 items-center justify-center rounded-lg border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={favicon} alt="আইকন" className="size-8 object-contain" />
                <button
                  type="button"
                  aria-label="আইকন সরান"
                  onClick={() => setFavicon("")}
                  className="bg-background absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border"
                >
                  <X className="size-3.5" />
                </button>
              </span>
            ) : null}
            <ImageUploader label={favicon ? "আইকন বদলান" : "আইকন আপলোড"} onUploaded={setFavicon} />
          </div>
          {errors.favicon ? <p className="text-destructive text-sm">{errors.favicon[0]}</p> : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="ফোন (কল করে অর্ডার)"
            name="phone"
            type="tel"
            inputMode="tel"
            placeholder="01XXXXXXXXX"
            defaultValue={initial.phone}
            errors={errors.phone}
          />
          <Field
            label="WhatsApp নম্বর"
            name="whatsapp"
            type="tel"
            inputMode="tel"
            placeholder="01XXXXXXXXX"
            defaultValue={initial.whatsapp.replace(/^88/, "")}
            errors={errors.whatsapp}
          />
        </div>
        <Field
          label="ফেসবুক পেজ (মেসেঞ্জার বোতামের জন্য)"
          name="messenger"
          placeholder="m.me/yourpage বা পেজের ইউজারনেম"
          defaultValue={initial.messenger}
          errors={errors.messenger}
        />
        <div className="grid gap-2">
          <Label htmlFor="address">ঠিকানা (ফুটার ও ইনভয়েসে)</Label>
          <Textarea id="address" name="address" rows={2} defaultValue={initial.address} />
        </div>
      </Section>

      <Section
        title="হোমপেজ ব্যানার"
        hint="দোকানের প্রথম পেজের ওপরে বড় ছবি — অফার, নতুন কালেকশন বা ফেসবুক কভার। না দিলে লেখা দেখাবে।"
      >
        <BannerField
          label="ব্যানার (চওড়া ছবি, যেমন ১৬০০×৬০০)"
          value={banner}
          onChange={setBanner}
          error={errors.banner?.[0]}
          wide
        />
        <BannerField
          label="মোবাইলের ব্যানার (ঐচ্ছিক — প্রায় বর্গাকার, যেমন ১০৮০×১০৮০; না দিলে ওপরেরটাই)"
          value={bannerMobile}
          onChange={setBannerMobile}
          error={errors.bannerMobile?.[0]}
        />
        <Field
          label="ব্যানারে চাপলে কোথায় যাবে (ঐচ্ছিক)"
          name="bannerLink"
          placeholder="/products বা /category/three-piece"
          defaultValue={initial.bannerLink}
          errors={errors.bannerLink}
        />
      </Section>

      <Section
        title="পণ্যের ছবিতে জুম"
        hint="কম্পিউটারে মাউস রাখলে ছবি বড় হয়ে দেখায়। মোবাইলে ছবিতে চাপলে সবসময় পুরো স্ক্রিনে খোলে।"
      >
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="ছবিতে জুম">
          {(
            [
              ["side", "পাশে বড় করে", "ছবির উপর চৌকো লেন্স, ডানে বড় ছবি"],
              ["inner", "ছবির ভেতরেই", "মাউসের জায়গায় ছবিটাই বড় হয়"],
              ["off", "বন্ধ", "মাউস রাখলে কিছু হয় না"],
            ] as const
          ).map(([v, label, sub]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={zoom === v}
              onClick={() => setZoom(v)}
              className={cn(
                "rounded-lg border p-3 text-left",
                zoom === v && "border-primary bg-primary/5",
              )}
            >
              <span className="block text-sm font-medium">{label}</span>
              <span className="text-muted-foreground block text-xs">{sub}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="রং" hint="বোতাম, দাম আর শিরোনামে এই রং বসে">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="দোকানের রং">
          {PRESETS.map((p) => (
            <button
              key={p.hex}
              type="button"
              role="radio"
              aria-checked={color.toLowerCase() === p.hex.toLowerCase()}
              aria-label={p.name}
              title={p.name}
              onClick={() => setColor(p.hex)}
              className={cn(
                "size-10 rounded-full border-2 border-transparent ring-offset-2",
                color.toLowerCase() === p.hex.toLowerCase() && "ring-foreground ring-2",
              )}
              style={{ backgroundColor: p.hex }}
            />
          ))}
          <label
            className="relative grid size-10 cursor-pointer place-items-center rounded-full border-2 border-dashed text-xs"
            title="নিজের রং"
          >
            <span aria-hidden>+</span>
            <input
              type="color"
              aria-label="নিজের রং"
              value={color}
              onChange={(e) => setColor(e.target.value.toUpperCase())}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
        <div className="flex items-center gap-3 rounded-lg border p-3">
          <span
            className="rounded-full px-4 py-2 text-sm font-medium text-white"
            style={{ backgroundColor: color }}
          >
            এখনই কিনুন
          </span>
          <span className="text-lg font-bold" style={{ color }}>
            ৳১,৬৬০
          </span>
          <span className="text-muted-foreground ml-auto font-mono text-xs">{color}</span>
        </div>
      </Section>

      <Section
        title="ডেলিভারি চার্জ"
        hint="চেকআউটে জেলা অনুযায়ী নিজে বসে। গাজীপুর ও নারায়ণগঞ্জ 'আশেপাশে' ধরা হয়।"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="ঢাকা সিটির ভেতরে (৳)"
            name="insideDhaka"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={String(initial.insideDhaka)}
            errors={errors.insideDhaka}
          />
          <Field
            label="ঢাকার আশেপাশে (৳)"
            name="subDhaka"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={String(initial.subDhaka)}
            errors={errors.subDhaka}
          />
          <Field
            label="ঢাকার বাইরে (৳)"
            name="outsideDhaka"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={String(initial.outsideDhaka)}
            errors={errors.outsideDhaka}
          />
        </div>
      </Section>

      <button
        type="submit"
        disabled={pending}
        className="bg-primary text-primary-foreground h-12 rounded-lg font-semibold disabled:opacity-60 sm:w-60"
      >
        {pending ? "সেভ হচ্ছে..." : "সেটিংস সেভ করুন"}
      </button>
    </form>
  );
}

function BannerField({
  label,
  value,
  onChange,
  error,
  wide = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  wide?: boolean;
}) {
  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      {value ? (
        <span className="bg-shelf relative block w-fit max-w-full rounded-lg border p-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt="ব্যানার"
            className={
              wide ? "h-28 w-auto max-w-full rounded-md object-contain" : "h-28 w-auto rounded-md"
            }
          />
          <button
            type="button"
            aria-label="ব্যানার সরান"
            onClick={() => onChange("")}
            className="bg-background absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border"
          >
            <X className="size-3.5" />
          </button>
        </span>
      ) : null}
      <ImageUploader label={value ? "ব্যানার বদলান" : "ব্যানার আপলোড"} onUploaded={onChange} />
      {error ? <p className="text-destructive text-sm">{error}</p> : null}
    </div>
  );
}
