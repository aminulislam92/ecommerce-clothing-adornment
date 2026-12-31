"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  cancelFlashSaleAction,
  createFlashSale,
  saveAnnouncementsAction,
  saveAutoOffersAction,
} from "@/actions/admin/offers";
import type { AutoOffers } from "@/lib/pricing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

type Errs = Record<string, string[] | undefined>;
const Err = ({ e }: { e?: string[] }) =>
  e?.length ? <p className="text-destructive text-sm">{e[0]}</p> : null;

// ISO → <input type="datetime-local"> (বাংলাদেশ সময়)
export const toLocal = (iso: string | null) =>
  iso ? new Date(Date.parse(iso) + 6 * 3600 * 1000).toISOString().slice(0, 16) : "";

const newId = () => Math.random().toString(36).slice(2, 10);

// ───────────── O1 স্ক্রলিং অফার বার ─────────────

type Row = {
  id: string;
  text: string;
  href: string;
  code: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
};

export function AnnouncementForm({
  initial,
}: {
  initial: {
    enabled: boolean;
    speed: number;
    bg: string;
    fg: string;
    items: {
      id: string;
      text: string;
      href: string | null;
      code: string | null;
      startsAt: string | null;
      endsAt: string | null;
      isActive: boolean;
    }[];
  };
}) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [speed, setSpeed] = useState(String(initial.speed));
  const [bg, setBg] = useState(initial.bg);
  const [fg, setFg] = useState(initial.fg);
  const [rows, setRows] = useState<Row[]>(
    initial.items.map((i) => ({
      id: i.id,
      text: i.text,
      href: i.href ?? "",
      code: i.code ?? "",
      startsAt: toLocal(i.startsAt),
      endsAt: toLocal(i.endsAt),
      isActive: i.isActive,
    })),
  );
  const [errors, setErrors] = useState<Errs>({});
  const [pending, start] = useTransition();

  const set = (i: number, patch: Partial<Row>) =>
    setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) =>
    setRows((r) => {
      const j = i + d;
      if (j < 0 || j >= r.length) return r;
      const c = [...r];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });

  const save = () =>
    start(async () => {
      const res = await saveAnnouncementsAction({ enabled, speed, bg, fg, items: rows });
      if (res.ok) {
        setErrors({});
        toast.success(res.message ?? "সেভ হয়েছে");
      } else {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
      }
    });

  return (
    <section aria-labelledby="ann-h" className="grid gap-4 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="ann-h" className="font-semibold">
            স্ক্রলিং অফার বার
          </h2>
          <p className="text-muted-foreground text-sm">দোকানের সব পাতার একদম উপরে চলমান লেখা।</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="অফার বার চালু" />
          চালু
        </label>
      </div>

      {/* দেখতে কেমন হবে */}
      {rows.some((r) => r.text.trim()) ? (
        <div
          className="flex h-9 items-center gap-6 overflow-hidden rounded-md px-4 text-sm whitespace-nowrap"
          style={{ backgroundColor: bg, color: fg }}
          aria-label="নমুনা"
        >
          {rows
            .filter((r) => r.isActive && r.text.trim())
            .map((r) => (
              <span key={r.id}>
                {r.text}
                {r.code ? (
                  <span className="ml-2 rounded border border-current/40 px-1.5 font-mono text-xs">
                    {r.code.toUpperCase()}
                  </span>
                ) : null}
              </span>
            ))}
        </div>
      ) : null}

      <ol className="grid gap-3" aria-label="মেসেজগুলো">
        {rows.map((r, i) => (
          <li key={r.id} className="grid gap-2 rounded-lg border p-3" data-testid="ann-row">
            <div className="flex items-center gap-2">
              <Input
                aria-label={`মেসেজ ${i + 1}`}
                value={r.text}
                onChange={(e) => set(i, { text: e.target.value })}
                placeholder="যেমন: ৳১৫০০+ অর্ডারে ফ্রি ডেলিভারি"
                maxLength={140}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="উপরে"
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUp />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="নিচে"
                disabled={i === rows.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="মুছুন"
                onClick={() => setRows((x) => x.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Button>
            </div>
            <Err e={errors[`items.${i}.text`]} />
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="grid gap-1">
                <Label htmlFor={`ann-href-${r.id}`}>লিংক (ঐচ্ছিক)</Label>
                <Input
                  id={`ann-href-${r.id}`}
                  value={r.href}
                  onChange={(e) => set(i, { href: e.target.value })}
                  placeholder="/products?sale=1"
                />
                <Err e={errors[`items.${i}.href`]} />
              </div>
              <div className="grid gap-1">
                <Label htmlFor={`ann-code-${r.id}`}>কুপন কোড (ঐচ্ছিক — কপি করা যাবে)</Label>
                <Input
                  id={`ann-code-${r.id}`}
                  value={r.code}
                  onChange={(e) => set(i, { code: e.target.value.toUpperCase() })}
                  placeholder="EID10"
                />
                <Err e={errors[`items.${i}.code`]} />
              </div>
              <div className="grid gap-1">
                <Label htmlFor={`ann-s-${r.id}`}>শুরু (ঐচ্ছিক)</Label>
                <Input
                  id={`ann-s-${r.id}`}
                  type="datetime-local"
                  value={r.startsAt}
                  onChange={(e) => set(i, { startsAt: e.target.value })}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor={`ann-e-${r.id}`}>শেষ (ঐচ্ছিক)</Label>
                <Input
                  id={`ann-e-${r.id}`}
                  type="datetime-local"
                  value={r.endsAt}
                  onChange={(e) => set(i, { endsAt: e.target.value })}
                />
                <Err e={errors[`items.${i}.endsAt`]} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={r.isActive} onCheckedChange={(v) => set(i, { isActive: v })} />
              এই মেসেজ দেখাবে
            </label>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-end gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={rows.length >= 10}
          onClick={() =>
            setRows((r) => [
              ...r,
              {
                id: newId(),
                text: "",
                href: "",
                code: "",
                startsAt: "",
                endsAt: "",
                isActive: true,
              },
            ])
          }
        >
          <Plus /> মেসেজ যোগ করুন
        </Button>
        <div className="grid gap-1">
          <Label htmlFor="ann-speed">গতি (সেকেন্ড, বেশি = ধীর)</Label>
          <Input
            id="ann-speed"
            type="number"
            min={8}
            max={120}
            className="w-28"
            value={speed}
            onChange={(e) => setSpeed(e.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="ann-bg">পেছনের রং</Label>
          <input
            id="ann-bg"
            type="color"
            value={bg}
            onChange={(e) => setBg(e.target.value)}
            className="h-9 w-14 rounded border"
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="ann-fg">লেখার রং</Label>
          <input
            id="ann-fg"
            type="color"
            value={fg}
            onChange={(e) => setFg(e.target.value)}
            className="h-9 w-14 rounded border"
          />
        </div>
      </div>
      <Err e={errors.speed} />
      <div>
        <Button type="button" onClick={save} disabled={pending}>
          অফার বার সেভ করুন
        </Button>
      </div>
    </section>
  );
}

// ───────────── O3 কোড ছাড়া অফার ─────────────

type TierRow = { min: string; type: "PERCENT" | "FIXED"; value: string; maxDiscount: string };

export function AutoOffersForm({ initial }: { initial: AutoOffers }) {
  const [freeMin, setFreeMin] = useState(
    initial.freeDeliveryMin ? String(initial.freeDeliveryMin) : "",
  );
  const [tiers, setTiers] = useState<TierRow[]>(
    initial.tiers.map((t) => ({
      min: String(t.min),
      type: t.type,
      value: String(t.value),
      maxDiscount: t.maxDiscount ? String(t.maxDiscount) : "",
    })),
  );
  const [errors, setErrors] = useState<Errs>({});
  const [pending, start] = useTransition();
  const set = (i: number, p: Partial<TierRow>) =>
    setTiers((t) => t.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const save = () =>
    start(async () => {
      const res = await saveAutoOffersAction({ freeDeliveryMin: freeMin, tiers });
      if (res.ok) {
        setErrors({});
        toast.success(res.message ?? "সেভ হয়েছে");
      } else {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
      }
    });

  return (
    <section aria-labelledby="auto-h" className="grid gap-4 rounded-xl border p-4">
      <div>
        <h2 id="auto-h" className="font-semibold">
          কোড ছাড়া অফার
        </h2>
        <p className="text-muted-foreground text-sm">
          নির্দিষ্ট টাকার বেশি কিনলে নিজে থেকেই লাগে। কার্ট আর চেকআউটে &quot;আর ৳… কিনলে&quot; দেখায়।
          কুপনও দিলে যেটার ছাড় বেশি সেটাই লাগে।
        </p>
      </div>
      <div className="grid max-w-xs gap-1">
        <Label htmlFor="free-min">কত টাকার বেশি কিনলে ফ্রি ডেলিভারি (খালি = বন্ধ)</Label>
        <Input
          id="free-min"
          type="number"
          min={1}
          value={freeMin}
          onChange={(e) => setFreeMin(e.target.value)}
          placeholder="যেমন ১৫০০"
        />
        <Err e={errors.freeDeliveryMin} />
      </div>

      <div className="grid gap-2">
        <p className="text-sm font-medium">ছাড়ের ধাপ (সর্বোচ্চ ৩টি)</p>
        {tiers.map((t, i) => (
          <div key={i} className="flex flex-wrap items-end gap-2" data-testid="tier-row">
            <div className="grid gap-1">
              <Label htmlFor={`t-min-${i}`}>কত টাকার বেশি</Label>
              <Input
                id={`t-min-${i}`}
                type="number"
                className="w-28"
                value={t.min}
                onChange={(e) => set(i, { min: e.target.value })}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor={`t-type-${i}`}>ধরন</Label>
              <select
                id={`t-type-${i}`}
                className="border-input h-9 rounded-md border px-2 text-sm"
                value={t.type}
                onChange={(e) => set(i, { type: e.target.value as "PERCENT" | "FIXED" })}
              >
                <option value="PERCENT">% ছাড়</option>
                <option value="FIXED">৳ ছাড়</option>
              </select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor={`t-val-${i}`}>কত</Label>
              <Input
                id={`t-val-${i}`}
                type="number"
                className="w-24"
                value={t.value}
                onChange={(e) => set(i, { value: e.target.value })}
              />
            </div>
            {t.type === "PERCENT" ? (
              <div className="grid gap-1">
                <Label htmlFor={`t-max-${i}`}>সর্বোচ্চ ৳ (ঐচ্ছিক)</Label>
                <Input
                  id={`t-max-${i}`}
                  type="number"
                  className="w-28"
                  value={t.maxDiscount}
                  onChange={(e) => set(i, { maxDiscount: e.target.value })}
                />
              </div>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="ধাপ মুছুন"
              onClick={() => setTiers((x) => x.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </Button>
            <div className="basis-full">
              <Err e={errors[`tiers.${i}.min`] ?? errors[`tiers.${i}.value`]} />
            </div>
          </div>
        ))}
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={tiers.length >= 3}
            onClick={() =>
              setTiers((t) => [...t, { min: "", type: "PERCENT", value: "", maxDiscount: "" }])
            }
          >
            <Plus /> ধাপ যোগ করুন
          </Button>
        </div>
      </div>
      <div>
        <Button type="button" onClick={save} disabled={pending}>
          অফার সেভ করুন
        </Button>
      </div>
    </section>
  );
}

// ───────────── O5 ফ্ল্যাশ সেল ─────────────

export function FlashSaleForm({ products }: { products: { id: string; label: string }[] }) {
  const [name, setName] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [type, setType] = useState<"PERCENT" | "FIXED">("PERCENT");
  const [value, setValue] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [errors, setErrors] = useState<Errs>({});
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      const res = await createFlashSale({ name, startsAt, endsAt, type, value, productIds: ids });
      if (res.ok) {
        setErrors({});
        setName("");
        setValue("");
        setIds([]);
        toast.success(res.message ?? "তৈরি হয়েছে");
      } else {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
      }
    });

  const found = q.trim()
    ? products
        .filter(
          (p) => !ids.includes(p.id) && p.label.toLowerCase().includes(q.trim().toLowerCase()),
        )
        .slice(0, 20)
    : [];

  return (
    <div className="grid gap-3 rounded-lg border p-3" aria-label="নতুন ফ্ল্যাশ সেল" role="group">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor="fs-name">নাম</Label>
          <Input
            id="fs-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="যেমন: শুক্রবারের ফ্ল্যাশ সেল"
          />
          <Err e={errors.name} />
        </div>
        <div className="flex items-end gap-2">
          <div className="grid gap-1">
            <Label htmlFor="fs-type">ছাড়</Label>
            <select
              id="fs-type"
              className="border-input h-9 rounded-md border px-2 text-sm"
              value={type}
              onChange={(e) => setType(e.target.value as "PERCENT" | "FIXED")}
            >
              <option value="PERCENT">% ছাড়</option>
              <option value="FIXED">৳ ছাড়</option>
            </select>
          </div>
          <div className="grid gap-1">
            <Label htmlFor="fs-value">কত</Label>
            <Input
              id="fs-value"
              type="number"
              className="w-28"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
        </div>
        <Err e={errors.value} />
        <div className="grid gap-1">
          <Label htmlFor="fs-start">শুরু</Label>
          <Input
            id="fs-start"
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
          />
          <Err e={errors.startsAt} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="fs-end">শেষ</Label>
          <Input
            id="fs-end"
            type="datetime-local"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
          />
          <Err e={errors.endsAt} />
        </div>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="fs-q">পণ্য</Label>
        <Input
          id="fs-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="নাম লিখে খুঁজুন"
        />
        {found.length ? (
          <ul className="max-h-40 overflow-y-auto rounded-md border">
            {found.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="hover:bg-muted w-full px-2 py-1 text-left text-sm"
                  onClick={() => {
                    setIds((l) => [...l, p.id]);
                    setQ("");
                  }}
                >
                  + {p.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {ids.length ? (
          <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="সেলের পণ্য">
            {ids.map((id) => (
              <li
                key={id}
                className="bg-muted flex items-center gap-1 rounded-full px-2 py-0.5 text-xs"
              >
                {products.find((p) => p.id === id)?.label ?? id}
                <button
                  type="button"
                  aria-label="সরান"
                  onClick={() => setIds((l) => l.filter((x) => x !== id))}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <Err e={errors.productIds} />
      </div>
      <p className="text-muted-foreground text-xs">
        সেলের সময় পণ্যের সেল দাম বদলে যায়, শেষ হলে আগের দাম নিজে থেকে ফেরে। ভ্যারিয়েন্টের দামেও একই
        ছাড়।
      </p>
      <div>
        <Button type="button" onClick={submit} disabled={pending}>
          ফ্ল্যাশ সেল তৈরি করুন
        </Button>
      </div>
    </div>
  );
}

export function CancelFlashSale({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      aria-label={`${name} বাতিল করুন`}
      className={cn(pending && "opacity-60")}
      onClick={() =>
        start(async () => {
          const r = await cancelFlashSaleAction(id);
          if (r.ok) toast.success(r.message ?? "বাতিল হয়েছে");
          else toast.error(r.error);
        })
      }
    >
      বাতিল
    </Button>
  );
}
