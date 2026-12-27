"use client";

import { Fragment, useState, useTransition } from "react";
import Link from "next/link";
import { useFieldArray, useWatch, type UseFormReturn } from "react-hook-form";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Plus, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { addAttributeValue } from "@/actions/admin/attributes";
import type { AttributeOption } from "@/lib/catalog-options";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/admin/native-select";
import { Swatch } from "@/components/admin/attribute-manager";
import type { ProductFormValues } from "@/components/admin/product-form";

export type VariantRow = ProductFormValues["variants"][number];

export const emptyVariant = (options: Record<string, string> = {}): VariantRow => ({
  options,
  sku: "",
  price: "",
  salePrice: "",
  costPrice: "",
  barcode: "",
  stock: "0",
  lowStockAt: "",
  weight: "",
  image: "",
  isActive: true,
});

const MAX_ATTRS = 3;
const MAX_VARIANTS = 150;

function skuPart(text: string) {
  return text
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 6);
}
/** নাম থেকে + ছোট এলোমেলো কোড — একই নামের দুটো পণ্যেও SKU আলাদা থাকে */
export function skuPrefix(text: string, code: string) {
  const name =
    text
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "")
      .slice(0, 8) || "SKU";
  return `${name}${code}`;
}
export const newSkuCode = () => Math.random().toString(36).slice(2, 5).toUpperCase();

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-destructive text-xs">{message}</p> : null;
}

type Err = (key: string) => string | undefined;

// ───────── সিম্পল পণ্য: একটাই স্টক ─────────

export function SimpleStock({ form, err }: { form: UseFormReturn<ProductFormValues>; err: Err }) {
  const { register } = form;
  return (
    <Card>
      <CardHeader>
        <CardTitle>স্টক ও কোড</CardTitle>
        <CardDescription>
          দাম ডান পাশের &ldquo;দাম&rdquo; ঘরে। এই পণ্যের কোনো সাইজ/রঙ নেই।
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="v0-sku">SKU (পণ্যের কোড) *</Label>
          <Input
            id="v0-sku"
            className="font-mono uppercase"
            aria-invalid={!!err("variants.0.sku")}
            {...register("variants.0.sku")}
          />
          <FieldError message={err("variants.0.sku")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="v0-stock">স্টক *</Label>
          <Input
            id="v0-stock"
            type="number"
            min={0}
            step={1}
            aria-invalid={!!err("variants.0.stock")}
            {...register("variants.0.stock")}
          />
          <FieldError message={err("variants.0.stock")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="v0-cost">কেনা দাম (৳)</Label>
          <Input
            id="v0-cost"
            type="number"
            min={0}
            step="0.01"
            {...register("variants.0.costPrice")}
          />
          <FieldError message={err("variants.0.costPrice")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="v0-barcode">বারকোড</Label>
          <Input id="v0-barcode" {...register("variants.0.barcode")} />
          <FieldError message={err("variants.0.barcode")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="v0-weight">ওজন (গ্রাম)</Label>
          <Input id="v0-weight" type="number" min={0} step={1} {...register("variants.0.weight")} />
          <FieldError message={err("variants.0.weight")} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="v0-low">কম স্টকের সতর্কতা (এর নিচে)</Label>
          <Input
            id="v0-low"
            type="number"
            min={0}
            step={1}
            placeholder="খালি = দোকানের সাধারণ সীমা"
            {...register("variants.0.lowStockAt")}
          />
          <FieldError message={err("variants.0.lowStockAt")} />
        </div>
      </CardContent>
    </Card>
  );
}

// ───────── ভ্যারিয়েবল পণ্য ─────────

export function VariableEditor({
  form,
  err,
  attributes: initialAttributes,
}: {
  form: UseFormReturn<ProductFormValues>;
  err: Err;
  attributes: AttributeOption[];
}) {
  const { control, register, getValues, setValue } = form;
  const [catalog, setCatalog] = useState(initialAttributes);
  const attrs = useFieldArray({ control, name: "attributes" });
  const variants = useFieldArray({ control, name: "variants" });
  const chosen = useWatch({ control, name: "attributes" }) ?? [];
  const rows = useWatch({ control, name: "variants" }) ?? [];
  const images = useWatch({ control, name: "images" }) ?? [];
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const [code] = useState(newSkuCode);

  const attrById = new Map(catalog.map((a) => [a.id, a]));
  const valueById = new Map(catalog.flatMap((a) => a.values.map((v) => [v.id, v] as const)));
  const unused = catalog.filter((a) => !chosen.some((c) => c.attributeId === a.id));
  const comboKey = (o: Record<string, string>) =>
    chosen.map((c) => o[c.attributeId] ?? "").join("|");

  function addAttribute(id: string) {
    if (!id) return;
    attrs.append({ attributeId: id, valueIds: [] });
  }

  function removeAttribute(i: number) {
    const id = chosen[i]!.attributeId;
    attrs.remove(i);
    // ওই অ্যাট্রিবিউট বাদে একই রকম হয়ে যাওয়া ভ্যারিয়েন্ট একটাই রাখা
    const rest = chosen.filter((_, j) => j !== i);
    const seen = new Set<string>();
    const next = getValues("variants")
      .map((v) => {
        const { [id]: _drop, ...options } = v.options;
        return { ...v, options };
      })
      .filter((v) => {
        const k = rest.map((c) => v.options[c.attributeId] ?? "").join("|");
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    const removed = getValues("variants").length - next.length;
    variants.replace(next.length ? next : [emptyVariant()]);
    if (removed)
      toast.message(`একই রকম হয়ে যাওয়া ${removed.toLocaleString("bn-BD")}টি ভ্যারিয়েন্ট সরানো হয়েছে`);
  }

  function toggleValue(i: number, valueId: string) {
    const attr = chosen[i]!;
    const order = attrById.get(attr.attributeId)?.values.map((v) => v.id) ?? [];
    const on = attr.valueIds.includes(valueId);
    const next = on ? attr.valueIds.filter((v) => v !== valueId) : [...attr.valueIds, valueId];
    next.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    setValue(`attributes.${i}.valueIds`, next, { shouldDirty: true });
    if (on) {
      const keep = getValues("variants").filter((v) => v.options[attr.attributeId] !== valueId);
      const removed = getValues("variants").length - keep.length;
      if (removed) {
        variants.replace(keep.length ? keep : [emptyVariant()]);
        toast.message(`এই মানের ${removed.toLocaleString("bn-BD")}টি ভ্যারিয়েন্ট সরানো হয়েছে`);
      }
    }
  }

  function addValue(i: number, text: string, done: () => void) {
    const attrId = chosen[i]!.attributeId;
    start(async () => {
      const r = await addAttributeValue(attrId, { value: text, hex: "", image: "" });
      if (!r.ok) return void toast.error(r.fieldErrors?.value?.[0] ?? r.error);
      if (!r.data) return;
      const v = r.data;
      setCatalog((cat) =>
        cat.map((a) =>
          a.id === attrId && !a.values.some((x) => x.id === v.id)
            ? { ...a, values: [...a.values, v] }
            : a,
        ),
      );
      const cur = getValues(`attributes.${i}.valueIds`);
      if (!cur.includes(v.id))
        setValue(`attributes.${i}.valueIds`, [...cur, v.id], { shouldDirty: true });
      done();
    });
  }

  /** বাছাই করা মানগুলোর সব কম্বিনেশন — যেগুলো আগে থেকে আছে সেগুলো (স্টক/দামসহ) রেখে */
  function generate() {
    if (!chosen.length) return toast.error("আগে অ্যাট্রিবিউট যোগ করুন");
    const empty = chosen.find((c) => c.valueIds.length === 0);
    if (empty)
      return toast.error(`"${attrById.get(empty.attributeId)?.name}"-এর অন্তত একটি মান বাছাই করুন`);
    let combos: Record<string, string>[] = [{}];
    for (const c of chosen)
      combos = combos.flatMap((o) => c.valueIds.map((v) => ({ ...o, [c.attributeId]: v })));
    if (combos.length > MAX_VARIANTS)
      return toast.error(`${combos.length}টি কম্বিনেশন — সর্বোচ্চ ${MAX_VARIANTS}টি। কিছু মান কমান।`);

    const current = getValues("variants");
    const taken = new Set<string>();
    const keyOf = (o: Record<string, string>) =>
      chosen.map((c) => o[c.attributeId] ?? "").join("|");
    // আগের ভ্যারিয়েন্টে নতুন অ্যাট্রিবিউটের মান না থাকলে প্রথম খালি কম্বিনেশনে বসানো (স্টক/দাম হারায় না)
    const kept = current
      .filter((v) => v.id || v.sku || Object.keys(v.options).length || Number(v.stock) > 0)
      .map((v) => {
        const complete = chosen.every((c) => c.valueIds.includes(v.options[c.attributeId] ?? ""));
        if (complete && !taken.has(keyOf(v.options))) {
          taken.add(keyOf(v.options));
          return v;
        }
        const fit = combos.find(
          (o) =>
            !taken.has(keyOf(o)) &&
            chosen.every(
              (c) =>
                !v.options[c.attributeId] ||
                !c.valueIds.includes(v.options[c.attributeId]!) ||
                v.options[c.attributeId] === o[c.attributeId],
            ),
        );
        if (!fit) return null;
        taken.add(keyOf(fit));
        return { ...v, options: fit };
      })
      .filter(Boolean) as VariantRow[];

    const prefix = skuPrefix(getValues("slug") || getValues("name"), code);
    const skus = new Set(kept.map((v) => v.sku.toUpperCase()));
    let n = kept.length;
    const fresh = combos
      .filter((o) => !taken.has(keyOf(o)))
      .map((o) => {
        const parts = chosen.map((c) => skuPart(valueById.get(o[c.attributeId]!)?.value ?? ""));
        let sku = [prefix, ...parts.filter(Boolean)].join("-");
        if (skus.has(sku) || parts.some((p) => !p)) sku = `${prefix}-${++n}`;
        while (skus.has(sku)) sku = `${prefix}-${++n}`;
        skus.add(sku);
        const v = emptyVariant(o);
        v.sku = sku;
        return v;
      });
    // অ্যাট্রিবিউটের ক্রমে সাজানো
    const all = [...kept, ...fresh].sort((a, b) => {
      for (const c of chosen) {
        const order = attrById.get(c.attributeId)?.values.map((v) => v.id) ?? [];
        const d =
          order.indexOf(a.options[c.attributeId]!) - order.indexOf(b.options[c.attributeId]!);
        if (d) return d;
      }
      return 0;
    });
    variants.replace(all);
    setSelected(new Set());
    toast.success(
      fresh.length
        ? `${fresh.length.toLocaleString("bn-BD")}টি নতুন ভ্যারিয়েন্ট যোগ হয়েছে — মোট ${all.length.toLocaleString("bn-BD")}টি`
        : "সব কম্বিনেশন আগে থেকেই আছে",
    );
  }

  // ───── একসাথে এডিট ─────
  const allIds = variants.fields.map((f) => f.id);
  const targets = () =>
    variants.fields.flatMap((f, i) => (selected.size === 0 || selected.has(f.id) ? [i] : []));
  const [bulkField, setBulkField] = useState<"price" | "salePrice" | "stock" | "costPrice" | "pct">(
    "price",
  );
  const [bulkValue, setBulkValue] = useState("");
  function applyBulk() {
    const idx = targets();
    if (!idx.length) return;
    const raw = bulkValue.trim();
    if (bulkField === "pct") {
      const pct = Number(raw);
      if (!Number.isFinite(pct) || pct <= -100 || pct > 500)
        return toast.error("যেমন 10 বা -15 লিখুন");
      const base = Number(getValues("basePrice")) || 0;
      for (const i of idx) {
        const cur = Number(getValues(`variants.${i}.price`) || base);
        setValue(
          `variants.${i}.price`,
          (Math.round(cur * (1 + pct / 100) * 100) / 100).toString(),
          {
            shouldDirty: true,
          },
        );
      }
    } else {
      if (raw !== "" && !(Number(raw) >= 0)) return toast.error("০ বা তার বেশি সংখ্যা লিখুন");
      if (bulkField === "stock" && (raw === "" || !Number.isInteger(Number(raw))))
        return toast.error("স্টকে পূর্ণ সংখ্যা লিখুন");
      for (const i of idx) setValue(`variants.${i}.${bulkField}`, raw, { shouldDirty: true });
    }
    setBulkValue("");
    toast.success(`${idx.length.toLocaleString("bn-BD")}টি ভ্যারিয়েন্টে বসানো হয়েছে`);
  }
  function setActive(on: boolean) {
    for (const i of targets()) setValue(`variants.${i}.isActive`, on, { shouldDirty: true });
  }
  function removeSelected() {
    const idx = variants.fields.flatMap((f, i) => (selected.has(f.id) ? [i] : []));
    if (!idx.length) return;
    if (idx.length === variants.fields.length) return toast.error("অন্তত একটি ভ্যারিয়েন্ট রাখতে হবে");
    variants.remove(idx);
    setSelected(new Set());
  }

  const toggleRow = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const toggleOpen = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const totalStock = rows.reduce((s, v) => s + (v.isActive ? Number(v.stock) || 0 : 0), 0);
  const dupes = new Set<string>();
  {
    const seen = new Set<string>();
    for (const v of rows) {
      const k = comboKey(v.options);
      if (seen.has(k)) dupes.add(k);
      seen.add(k);
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>অ্যাট্রিবিউট</CardTitle>
          <CardDescription>
            কোন কোন জিনিসে ভ্যারিয়েন্ট আলাদা — সাইজ, রঙ, কাপড়… সর্বোচ্চ{" "}
            {MAX_ATTRS.toLocaleString("bn-BD")}টি। যে মানগুলো এই পণ্যে আছে সেগুলো চাপ দিয়ে বাছাই করুন।
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {attrs.fields.map((f, i) => {
            const c = chosen[i];
            const a = c ? attrById.get(c.attributeId) : undefined;
            if (!a || !c) return null;
            return (
              <AttributePicker
                key={f.id}
                attr={a}
                valueIds={c.valueIds}
                error={err(`attributes.${i}.valueIds`) ?? err(`attributes.${i}.attributeId`)}
                first={i === 0}
                last={i === attrs.fields.length - 1}
                pending={pending}
                onToggle={(v) => toggleValue(i, v)}
                onAdd={(text, done) => addValue(i, text, done)}
                onMove={(dir) => attrs.move(i, i + dir)}
                onRemove={() => removeAttribute(i)}
              />
            );
          })}
          <FieldError message={err("attributes")} />
          <div className="flex flex-wrap items-center gap-2">
            {attrs.fields.length < MAX_ATTRS && unused.length ? (
              <NativeSelect
                aria-label="অ্যাট্রিবিউট যোগ করুন"
                value=""
                onChange={(e) => addAttribute(e.target.value)}
                className="h-9 w-56"
              >
                <option value="">+ অ্যাট্রিবিউট যোগ করুন</option>
                {unused.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </NativeSelect>
            ) : null}
            <Link
              href="/admin/attributes"
              target="_blank"
              className="text-primary text-sm underline-offset-4 hover:underline"
            >
              নতুন অ্যাট্রিবিউট বানান
            </Link>
          </div>
          <Button type="button" variant="secondary" className="w-fit" onClick={generate}>
            <Wand2 /> সব কম্বিনেশন তৈরি করুন
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            ভ্যারিয়েন্ট ({variants.fields.length.toLocaleString("bn-BD")}টি · মোট স্টক{" "}
            {totalStock.toLocaleString("bn-BD")})
          </CardTitle>
          <CardDescription>
            দাম খালি রাখলে পণ্যের দাম খাটে। বন্ধ করা ভ্যারিয়েন্ট দোকানে বিক্রি হয় না, কিন্তু মুছে যায় না।
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="bg-muted/50 flex flex-wrap items-center gap-2 rounded-lg p-2 text-sm">
            <span className="text-muted-foreground">
              {selected.size ? `${selected.size.toLocaleString("bn-BD")}টি বাছাই করা` : "সবগুলোতে"}:
            </span>
            <NativeSelect
              aria-label="কী বসাবেন"
              value={bulkField}
              onChange={(e) => setBulkField(e.target.value as typeof bulkField)}
              className="h-8 w-40"
            >
              <option value="price">দাম বসান</option>
              <option value="salePrice">সেল দাম বসান</option>
              <option value="stock">স্টক বসান</option>
              <option value="costPrice">কেনা দাম বসান</option>
              <option value="pct">দাম % বাড়ান/কমান</option>
            </NativeSelect>
            <Input
              aria-label="মান"
              type="number"
              step="any"
              value={bulkValue}
              onChange={(e) => setBulkValue(e.target.value)}
              placeholder={bulkField === "pct" ? "যেমন 10 বা -15" : "খালি = মুছে দিন"}
              className="h-8 w-36"
            />
            <Button type="button" size="sm" variant="outline" onClick={applyBulk}>
              বসান
            </Button>
            <span className="bg-border mx-1 hidden h-5 w-px sm:block" />
            <Button type="button" size="sm" variant="ghost" onClick={() => setActive(true)}>
              চালু
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setActive(false)}>
              বন্ধ
            </Button>
            {selected.size ? (
              <Button type="button" size="sm" variant="ghost" onClick={removeSelected}>
                <Trash2 className="text-destructive" /> সরান
              </Button>
            ) : null}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="text-muted-foreground text-left">
                  <th className="w-8 p-1">
                    <input
                      type="checkbox"
                      aria-label="সব বাছাই"
                      checked={selected.size > 0 && selected.size === allIds.length}
                      onChange={(e) => setSelected(e.target.checked ? new Set(allIds) : new Set())}
                      className="size-4"
                    />
                  </th>
                  <th className="min-w-64 p-1 font-normal">ভ্যারিয়েন্ট</th>
                  <th className="p-1 font-normal">SKU *</th>
                  <th className="p-1 font-normal">দাম (৳)</th>
                  <th className="p-1 font-normal">সেল দাম (৳)</th>
                  <th className="p-1 font-normal">স্টক *</th>
                  <th className="p-1 font-normal">চালু</th>
                  <th className="w-16" />
                </tr>
              </thead>
              <tbody>
                {variants.fields.map((f, i) => {
                  const v = rows[i] ?? f;
                  const isOpen = open.has(f.id);
                  const optErr = err(`variants.${i}.options`);
                  const dup = chosen.length > 0 && dupes.has(comboKey(v.options));
                  return (
                    <Fragment key={f.id}>
                      <tr className={cn("border-t align-top", !v.isActive && "opacity-60")}>
                        <td className="p-1 pt-3">
                          <input
                            type="checkbox"
                            aria-label="এই ভ্যারিয়েন্ট বাছাই"
                            checked={selected.has(f.id)}
                            onChange={() => toggleRow(f.id)}
                            className="size-4"
                          />
                        </td>
                        <td className="p-1">
                          <div className="flex gap-1.5">
                            {chosen.map((c) => {
                              const a = attrById.get(c.attributeId);
                              const val = valueById.get(v.options[c.attributeId] ?? "");
                              return (
                                <span key={c.attributeId} className="flex items-center gap-1">
                                  {a && val ? <Swatch kind={a.kind} value={val} /> : null}
                                  <NativeSelect
                                    aria-label={a?.name}
                                    value={v.options[c.attributeId] ?? ""}
                                    aria-invalid={!!optErr || dup}
                                    onChange={(e) =>
                                      setValue(
                                        `variants.${i}.options`,
                                        {
                                          ...getValues(`variants.${i}.options`),
                                          [c.attributeId]: e.target.value,
                                        },
                                        { shouldDirty: true },
                                      )
                                    }
                                    className="h-9 w-28"
                                  >
                                    <option value="">{a?.name}…</option>
                                    {c.valueIds.map((id) => (
                                      <option key={id} value={id}>
                                        {valueById.get(id)?.value}
                                      </option>
                                    ))}
                                  </NativeSelect>
                                </span>
                              );
                            })}
                          </div>
                          <FieldError message={optErr ?? (dup ? "একই কম্বিনেশন দুবার" : undefined)} />
                        </td>
                        <td className="p-1">
                          <Input
                            aria-label="SKU"
                            className="h-9 min-w-36 font-mono uppercase"
                            aria-invalid={!!err(`variants.${i}.sku`)}
                            {...register(`variants.${i}.sku`)}
                          />
                          <FieldError message={err(`variants.${i}.sku`)} />
                        </td>
                        <td className="p-1">
                          <Input
                            aria-label="দাম"
                            type="number"
                            min={0}
                            step="0.01"
                            placeholder="পণ্যের দাম"
                            className="h-9 w-28"
                            {...register(`variants.${i}.price`)}
                          />
                          <FieldError message={err(`variants.${i}.price`)} />
                        </td>
                        <td className="p-1">
                          <Input
                            aria-label="সেল দাম"
                            type="number"
                            min={0}
                            step="0.01"
                            className="h-9 w-28"
                            aria-invalid={!!err(`variants.${i}.salePrice`)}
                            {...register(`variants.${i}.salePrice`)}
                          />
                          <FieldError message={err(`variants.${i}.salePrice`)} />
                        </td>
                        <td className="p-1">
                          <Input
                            aria-label="স্টক"
                            type="number"
                            min={0}
                            step={1}
                            className="h-9 w-20"
                            aria-invalid={!!err(`variants.${i}.stock`)}
                            {...register(`variants.${i}.stock`)}
                          />
                          <FieldError message={err(`variants.${i}.stock`)} />
                        </td>
                        <td className="p-1 pt-2.5">
                          <Switch
                            aria-label="বিক্রি চালু"
                            checked={v.isActive}
                            onCheckedChange={(on) =>
                              setValue(`variants.${i}.isActive`, on, { shouldDirty: true })
                            }
                          />
                        </td>
                        <td className="p-1">
                          <div className="flex">
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label={
                                isOpen ? "আরও ঘর লুকান" : "আরও ঘর: কেনা দাম, বারকোড, ওজন, ছবি"
                              }
                              aria-expanded={isOpen}
                              onClick={() => toggleOpen(f.id)}
                            >
                              {isOpen ? <ChevronUp /> : <ChevronDown />}
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label="ভ্যারিয়েন্ট সরান"
                              disabled={variants.fields.length === 1}
                              onClick={() => variants.remove(i)}
                            >
                              <Trash2 className="text-destructive" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr className="bg-muted/30">
                          <td />
                          <td colSpan={7} className="p-2">
                            <div className="grid gap-3 sm:grid-cols-4">
                              <div className="grid gap-1">
                                <Label className="text-xs" htmlFor={`v${i}-cost`}>
                                  কেনা দাম (৳)
                                </Label>
                                <Input
                                  id={`v${i}-cost`}
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  className="h-9"
                                  {...register(`variants.${i}.costPrice`)}
                                />
                              </div>
                              <div className="grid gap-1">
                                <Label className="text-xs" htmlFor={`v${i}-bc`}>
                                  বারকোড
                                </Label>
                                <Input
                                  id={`v${i}-bc`}
                                  className="h-9"
                                  {...register(`variants.${i}.barcode`)}
                                />
                                <FieldError message={err(`variants.${i}.barcode`)} />
                              </div>
                              <div className="grid gap-1">
                                <Label className="text-xs" htmlFor={`v${i}-wt`}>
                                  ওজন (গ্রাম)
                                </Label>
                                <Input
                                  id={`v${i}-wt`}
                                  type="number"
                                  min={0}
                                  step={1}
                                  className="h-9"
                                  {...register(`variants.${i}.weight`)}
                                />
                              </div>
                              <div className="grid gap-1">
                                <Label className="text-xs" htmlFor={`v${i}-low`}>
                                  কম স্টকের সীমা
                                </Label>
                                <Input
                                  id={`v${i}-low`}
                                  type="number"
                                  min={0}
                                  step={1}
                                  placeholder="সাধারণ সীমা"
                                  className="h-9"
                                  {...register(`variants.${i}.lowStockAt`)}
                                />
                              </div>
                            </div>
                            <fieldset className="mt-3">
                              <legend className="mb-1 text-xs">
                                এই ভ্যারিয়েন্ট বাছাই করলে যে ছবি দেখাবে
                              </legend>
                              {images.length ? (
                                <div className="flex flex-wrap gap-2">
                                  <label
                                    className={cn(
                                      "grid size-14 cursor-pointer place-items-center rounded-lg border text-xs",
                                      !v.image && "ring-primary ring-2",
                                    )}
                                  >
                                    <input
                                      type="radio"
                                      className="sr-only"
                                      checked={!v.image}
                                      onChange={() =>
                                        setValue(`variants.${i}.image`, "", { shouldDirty: true })
                                      }
                                    />
                                    নেই
                                  </label>
                                  {images.map((img, k) => (
                                    <label
                                      key={img.url}
                                      className={cn(
                                        "cursor-pointer overflow-hidden rounded-lg border",
                                        v.image === img.url && "ring-primary ring-2",
                                      )}
                                    >
                                      <input
                                        type="radio"
                                        className="sr-only"
                                        aria-label={`ছবি ${(k + 1).toLocaleString("bn-BD")}`}
                                        checked={v.image === img.url}
                                        onChange={() =>
                                          setValue(`variants.${i}.image`, img.url, {
                                            shouldDirty: true,
                                          })
                                        }
                                      />
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={img.url} alt="" className="size-14 object-cover" />
                                    </label>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-muted-foreground text-xs">
                                  উপরের &ldquo;ছবি&rdquo; অংশে আগে ছবি যোগ করুন
                                </p>
                              )}
                            </fieldset>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <FieldError message={err("variants")} />
          <Button
            type="button"
            variant="outline"
            className="w-fit"
            disabled={variants.fields.length >= MAX_VARIANTS}
            onClick={() => variants.append(emptyVariant())}
          >
            <Plus /> একটা সারি যোগ করুন
          </Button>
        </CardContent>
      </Card>
    </>
  );
}

function AttributePicker({
  attr,
  valueIds,
  error,
  first,
  last,
  pending,
  onToggle,
  onAdd,
  onMove,
  onRemove,
}: {
  attr: AttributeOption;
  valueIds: string[];
  error?: string;
  first: boolean;
  last: boolean;
  pending: boolean;
  onToggle: (valueId: string) => void;
  onAdd: (text: string, done: () => void) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [text, setText] = useState("");
  return (
    <fieldset className="grid gap-2 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <legend className="font-medium">
          {attr.name}{" "}
          <span className="text-muted-foreground text-sm font-normal">
            ({valueIds.length.toLocaleString("bn-BD")}টি বাছাই)
          </span>
        </legend>
        <div className="flex">
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label="উপরে"
            disabled={first}
            onClick={() => onMove(-1)}
          >
            <ArrowUp />
          </Button>
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label="নিচে"
            disabled={last}
            onClick={() => onMove(1)}
          >
            <ArrowDown />
          </Button>
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={`${attr.name} এই পণ্য থেকে সরান`}
            onClick={onRemove}
          >
            <X className="text-destructive" />
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {attr.values.map((v) => {
          const on = valueIds.includes(v.id);
          return (
            <button
              key={v.id}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(v.id)}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm",
                on ? "border-primary bg-primary/10 font-medium" : "text-muted-foreground",
              )}
            >
              <Swatch kind={attr.kind} value={v} />
              {v.value}
            </button>
          );
        })}
        {attr.values.length === 0 ? (
          <span className="text-muted-foreground text-sm">
            এখনো কোনো মান নেই — নিচে লিখে যোগ করুন
          </span>
        ) : null}
      </div>
      <div className="flex gap-2">
        <Input
          aria-label={`${attr.name}-এ নতুন মান`}
          placeholder={`নতুন ${attr.name}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (text.trim()) onAdd(text.trim(), () => setText(""));
            }
          }}
          className="h-8 w-48"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending || !text.trim()}
          onClick={() => onAdd(text.trim(), () => setText(""))}
        >
          <Plus /> যোগ
        </Button>
      </div>
      {error ? <p className="text-destructive text-xs">{error}</p> : null}
    </fieldset>
  );
}
