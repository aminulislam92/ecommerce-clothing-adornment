"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, useWatch, type Path } from "react-hook-form";
import { ArrowLeft, ArrowRight, Plus, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { saveProduct } from "@/actions/admin/products";
import type { ProductInput } from "@/validations/catalog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/admin/native-select";
import { ImageUploader } from "@/components/admin/image-uploader";

type Option = { id: string; label: string };

export type ProductFormValues = {
  name: string;
  nameBn: string;
  slug: string;
  description: string;
  specs: { label: string; value: string }[];
  basePrice: string;
  salePrice: string;
  categoryId: string;
  brandId: string;
  isActive: boolean;
  isFeatured: boolean;
  images: { url: string; alt: string }[];
  variants: {
    id?: string;
    size: string;
    color: string;
    sku: string;
    price: string;
    stock: string;
  }[];
};

const emptyVariant = { size: "", color: "", sku: "", price: "", stock: "0" };

// মেয়েদের পোশাক, শাড়ি, কসমেটিক্স ও গহনার দোকানে সবচেয়ে বেশি লাগে
const SPEC_SUGGESTIONS = [
  "কাপড়",
  "ধরন",
  "কামিজের ঝুল",
  "কামিজের বডি",
  "সালোয়ার",
  "ওড়না",
  "শাড়ির দৈর্ঘ্য",
  "ব্লাউজ পিস",
  "পাড়",
  "কাজ",
  "ম্যাটেরিয়াল",
  "প্লেটিং",
  "ওজন",
  "পাথর",
  "পরিমাণ",
  "মেয়াদ",
  "উৎপাদনকারী দেশ",
  "ত্বকের ধরন",
  "শেড",
  "যত্ন",
];

function skuPrefix(text: string) {
  return (text
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 8) || "SKU") as string;
}
function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-destructive text-sm">{message}</p> : null;
}

function skuPart(text: string) {
  return text
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 6);
}

export function ProductForm({
  productId,
  initial,
  categories,
  brands,
}: {
  productId?: string;
  initial?: ProductFormValues;
  categories: Option[];
  brands: Option[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [sizes, setSizes] = useState("");
  const [colors, setColors] = useState("");

  const form = useForm<ProductFormValues>({
    defaultValues: initial ?? {
      name: "",
      nameBn: "",
      slug: "",
      description: "",
      specs: [],
      basePrice: "",
      salePrice: "",
      categoryId: "",
      brandId: "",
      isActive: true,
      isFeatured: false,
      images: [],
      variants: [{ ...emptyVariant }],
    },
  });
  const { register, handleSubmit, getValues, setValue, setError, formState } = form;
  const [isActive, isFeatured] = useWatch({
    control: form.control,
    name: ["isActive", "isFeatured"],
  });
  const errors = formState.errors;
  const variants = useFieldArray({ control: form.control, name: "variants" });
  const images = useFieldArray({ control: form.control, name: "images" });
  const specs = useFieldArray({ control: form.control, name: "specs" });

  // সাইজ × কালার থেকে ভ্যারিয়েন্ট তৈরি (আগে থেকে থাকা কম্বিনেশন বাদ)
  function generateVariants() {
    const s = sizes
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    const c = colors
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    if (!s.length && !c.length) return toast.error("সাইজ বা কালার লিখুন, কমা দিয়ে আলাদা করে");
    const prefix = skuPrefix(getValues("slug") || getValues("name"));
    const existing = getValues("variants").filter((v) => v.sku || v.size || v.color);
    const have = new Set(existing.map((v) => `${v.size}|${v.color}`.toLowerCase()));
    const combos = (s.length ? s : [""]).flatMap((size) =>
      (c.length ? c : [""]).map((color) => ({ size, color })),
    );
    const fresh = combos
      .filter((x) => !have.has(`${x.size}|${x.color}`.toLowerCase()))
      .map((x) => ({
        ...emptyVariant,
        ...x,
        sku: [prefix, skuPart(x.color), skuPart(x.size)].filter(Boolean).join("-"),
      }));
    variants.replace([...existing, ...fresh]);
    toast.success(`${fresh.length}টি ভ্যারিয়েন্ট যোগ হয়েছে`);
  }

  function onSubmit(values: ProductFormValues) {
    const input: ProductInput = {
      ...values,
      images: values.images,
      variants: values.variants.map((v) => ({ ...v, price: v.price, stock: v.stock })),
    };
    startTransition(async () => {
      const res = await saveProduct(productId ?? null, input);
      if (res.ok) {
        toast.success(res.message);
        if (!productId) router.push("/admin/products");
        return;
      }
      if (res.error) toast.error(res.error);
      for (const [key, messages] of Object.entries(res.fieldErrors ?? {})) {
        if (messages?.[0]) setError(key as Path<ProductFormValues>, { message: messages[0] });
      }
    });
  }

  const err = (key: string) => {
    const parts = key.split(".");
    let cur: unknown = errors;
    for (const p of parts) cur = (cur as Record<string, unknown> | undefined)?.[p];
    return (cur as { message?: string } | undefined)?.message;
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>মূল তথ্য</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="name">পণ্যের নাম (ইংরেজি) *</Label>
              <Input
                id="name"
                aria-invalid={!!err("name")}
                {...register("name", { required: true })}
              />
              <FieldError message={err("name")} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="nameBn">বাংলা নাম</Label>
              <Input id="nameBn" {...register("nameBn")} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="slug">স্লাগ (URL) — খালি রাখলে নাম থেকে তৈরি হবে</Label>
              <Input
                id="slug"
                placeholder="cotton-panjabi-white"
                aria-invalid={!!err("slug")}
                {...register("slug")}
              />
              <FieldError message={err("slug")} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="description">বিবরণ</Label>
              <Textarea id="description" rows={6} {...register("description")} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>বৈশিষ্ট্য</CardTitle>
            <CardDescription>
              কাস্টমার যা জানতে চায়: কাপড়, ঝুল, ম্যাটেরিয়াল, মেয়াদ। নাম লিখতে শুরু করলে পরামর্শ দেখাবে।
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <datalist id="spec-labels">
              {SPEC_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            {specs.fields.map((f, i) => (
              <div key={f.id} className="grid grid-cols-[1fr_1.5fr_auto] gap-2">
                <Input
                  aria-label="বৈশিষ্ট্যের নাম"
                  list="spec-labels"
                  placeholder="যেমন: কাপড়"
                  {...register(`specs.${i}.label`)}
                />
                <Input aria-label="মান" placeholder="যেমন: সুতি" {...register(`specs.${i}.value`)} />
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="বৈশিষ্ট্য সরান"
                  onClick={() => specs.remove(i)}
                >
                  <Trash2 className="text-destructive" />
                </Button>
              </div>
            ))}
            <FieldError message={err("specs")} />
            <Button
              type="button"
              variant="outline"
              className="w-fit"
              onClick={() => specs.append({ label: "", value: "" })}
            >
              <Plus /> বৈশিষ্ট্য যোগ করুন
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>ছবি</CardTitle>
            <CardDescription>
              প্রথম ছবিটি প্রধান ছবি হিসেবে দেখাবে। তীর দিয়ে ক্রম বদলান।
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {images.fields.length ? (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {images.fields.map((img, i) => (
                  <div key={img.id} className="group relative overflow-hidden rounded-lg border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.url} alt="" className="aspect-square w-full object-cover" />
                    {i === 0 ? (
                      <span className="bg-primary text-primary-foreground absolute top-1 left-1 rounded px-1.5 text-xs">
                        প্রধান
                      </span>
                    ) : null}
                    <div className="bg-background/80 absolute inset-x-0 bottom-0 flex justify-between p-1">
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label="আগে"
                        disabled={i === 0}
                        onClick={() => images.move(i, i - 1)}
                      >
                        <ArrowLeft />
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label="ছবি সরান"
                        onClick={() => images.remove(i)}
                      >
                        <X className="text-destructive" />
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label="পরে"
                        disabled={i === images.fields.length - 1}
                        onClick={() => images.move(i, i + 1)}
                      >
                        <ArrowRight />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">কোনো ছবি নেই</p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <ImageUploader multiple onUploaded={(url) => images.append({ url, alt: "" })} />
            </div>
            <FieldError message={err("images")} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>ভ্যারিয়েন্ট ও স্টক</CardTitle>
            <CardDescription>
              সাইজ/কালার না থাকলে একটি সারিতে শুধু SKU ও স্টক দিন। দাম খালি রাখলে পণ্যের দাম প্রযোজ্য।
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="bg-muted/50 grid gap-2 rounded-lg p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div className="grid gap-1">
                <Label htmlFor="gen-sizes" className="text-xs">
                  সাইজ (কমা দিয়ে)
                </Label>
                <Input
                  id="gen-sizes"
                  placeholder="S, M, L, XL"
                  value={sizes}
                  onChange={(e) => setSizes(e.target.value)}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="gen-colors" className="text-xs">
                  কালার (কমা দিয়ে)
                </Label>
                <Input
                  id="gen-colors"
                  placeholder="White, Black"
                  value={colors}
                  onChange={(e) => setColors(e.target.value)}
                />
              </div>
              <Button type="button" variant="secondary" onClick={generateVariants}>
                <Wand2 /> তৈরি করুন
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="text-muted-foreground text-left">
                    <th className="p-1 font-normal">সাইজ</th>
                    <th className="p-1 font-normal">কালার</th>
                    <th className="p-1 font-normal">SKU *</th>
                    <th className="p-1 font-normal">আলাদা দাম (৳)</th>
                    <th className="p-1 font-normal">স্টক *</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {variants.fields.map((v, i) => (
                    <tr key={v.id} className="align-top">
                      <td className="p-1">
                        <Input
                          aria-label="সাইজ"
                          aria-invalid={!!err(`variants.${i}.size`)}
                          {...register(`variants.${i}.size`)}
                        />
                        <FieldError message={err(`variants.${i}.size`)} />
                      </td>
                      <td className="p-1">
                        <Input aria-label="কালার" {...register(`variants.${i}.color`)} />
                      </td>
                      <td className="p-1">
                        <Input
                          aria-label="SKU"
                          className="min-w-44 font-mono uppercase"
                          aria-invalid={!!err(`variants.${i}.sku`)}
                          {...register(`variants.${i}.sku`)}
                        />
                        <FieldError message={err(`variants.${i}.sku`)} />
                      </td>
                      <td className="p-1">
                        <Input
                          aria-label="আলাদা দাম"
                          type="number"
                          min={0}
                          step="0.01"
                          {...register(`variants.${i}.price`)}
                        />
                        <FieldError message={err(`variants.${i}.price`)} />
                      </td>
                      <td className="p-1">
                        <Input
                          aria-label="স্টক"
                          type="number"
                          min={0}
                          step={1}
                          aria-invalid={!!err(`variants.${i}.stock`)}
                          {...register(`variants.${i}.stock`)}
                        />
                        <FieldError message={err(`variants.${i}.stock`)} />
                      </td>
                      <td className="p-1">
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
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <FieldError message={err("variants")} />
            <Button
              type="button"
              variant="outline"
              className="w-fit"
              onClick={() => variants.append({ ...emptyVariant })}
            >
              <Plus /> সারি যোগ করুন
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="grid content-start gap-6">
        <Card>
          <CardHeader>
            <CardTitle>অবস্থা</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <label className="flex items-center justify-between text-sm">
              স্টোরে দেখানো হবে
              <Switch
                checked={isActive}
                onCheckedChange={(v) => setValue("isActive", v, { shouldDirty: true })}
              />
            </label>
            <label className="flex items-center justify-between text-sm">
              ফিচার্ড (হোমপেজে)
              <Switch
                checked={isFeatured}
                onCheckedChange={(v) => setValue("isFeatured", v, { shouldDirty: true })}
              />
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>দাম</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="basePrice">আসল দাম (৳) *</Label>
              <Input
                id="basePrice"
                type="number"
                min={0}
                step="0.01"
                aria-invalid={!!err("basePrice")}
                {...register("basePrice", { required: true })}
              />
              <FieldError message={err("basePrice")} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="salePrice">সেল প্রাইস (৳)</Label>
              <Input
                id="salePrice"
                type="number"
                min={0}
                step="0.01"
                aria-invalid={!!err("salePrice")}
                {...register("salePrice")}
              />
              <FieldError message={err("salePrice")} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>শ্রেণী</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="categoryId">ক্যাটাগরি *</Label>
              <NativeSelect
                id="categoryId"
                aria-invalid={!!err("categoryId")}
                {...register("categoryId", { required: true })}
              >
                <option value="">— বাছাই করুন —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </NativeSelect>
              <FieldError message={err("categoryId")} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="brandId">ব্র্যান্ড</Label>
              <NativeSelect id="brandId" {...register("brandId")}>
                <option value="">— নেই —</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </CardContent>
        </Card>

        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "সেভ হচ্ছে..." : productId ? "পরিবর্তন সেভ করুন" : "পণ্য যোগ করুন"}
        </Button>
      </div>
    </form>
  );
}
