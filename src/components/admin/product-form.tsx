"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, useWatch, type Path } from "react-hook-form";
import { ArrowLeft, ArrowRight, Plus, Trash2, X } from "lucide-react";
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
import {
  SimpleStock,
  VariableEditor,
  emptyVariant,
  newSkuCode,
  skuPrefix,
} from "@/components/admin/product-variants";
import type { AttributeOption } from "@/lib/catalog-options";
import { cn } from "@/lib/utils";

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
  type: "SIMPLE" | "VARIABLE";
  attributes: { attributeId: string; valueIds: string[] }[];
  variants: {
    id?: string;
    options: Record<string, string>;
    sku: string;
    price: string;
    salePrice: string;
    costPrice: string;
    barcode: string;
    stock: string;
    lowStockAt: string;
    weight: string;
    image: string;
    isActive: boolean;
  }[];
};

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

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-destructive text-sm">{message}</p> : null;
}

export function ProductForm({
  productId,
  initial,
  categories,
  brands,
  attributes,
}: {
  productId?: string;
  initial?: ProductFormValues;
  categories: Option[];
  brands: Option[];
  attributes: AttributeOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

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
      type: "SIMPLE",
      attributes: [],
      variants: [emptyVariant()],
    },
  });
  const { register, handleSubmit, setValue, setError, clearErrors, formState } = form;
  const [isActive, isFeatured, type, variantCount] = useWatch({
    control: form.control,
    name: ["isActive", "isFeatured", "type", "variants"],
  });
  const errors = formState.errors;
  const images = useFieldArray({ control: form.control, name: "images" });
  const specs = useFieldArray({ control: form.control, name: "specs" });

  function onSubmit(values: ProductFormValues) {
    const simple = values.type === "SIMPLE";
    const variants = simple ? values.variants.slice(0, 1) : values.variants;
    // সিম্পল পণ্যে SKU না দিলে নাম থেকে
    if (simple && !variants[0]!.sku.trim()) {
      const sku = skuPrefix(values.slug || values.name, newSkuCode());
      setValue("variants.0.sku", sku);
      variants[0] = { ...variants[0]!, sku };
    }
    const input: ProductInput = {
      ...values,
      attributes: simple ? [] : values.attributes,
      variants: variants.map((v) =>
        simple ? { ...v, options: {}, price: "", salePrice: "", image: "", isActive: true } : v,
      ),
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
    <form
      onSubmit={(e) => {
        // সার্ভারের আগের এরর না মুছলে react-hook-form পরের সাবমিট আটকে দেয়
        clearErrors();
        void handleSubmit(onSubmit)(e);
      }}
      className="grid gap-6 lg:grid-cols-[1fr_320px]"
    >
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
              প্রথম ছবিটি প্রধান ছবি হিসেবে দেখাবে। তীর দিয়ে ক্রম বদলান। দোকানে মাউস রাখলে ছবি বড় হয় —
              পরিষ্কার জুমের জন্য অন্তত ১২০০px চওড়া ছবি দিন (১৬০০px হলে সবচেয়ে ভালো)।
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {images.fields.length ? (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {images.fields.map((img, i) => (
                  <div key={img.id} className="group relative overflow-hidden rounded-lg border">
                    <SizedThumb url={img.url} />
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
              <ImageUploader
                multiple
                minWidth={ZOOM_MIN_WIDTH}
                onUploaded={(url) => images.append({ url, alt: "" })}
              />
            </div>
            <FieldError message={err("images")} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>পণ্যের ধরন</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["SIMPLE", "সিম্পল", "একটাই দাম আর স্টক — যেমন একটা নির্দিষ্ট গহনা বা কসমেটিক্স"],
                ["VARIABLE", "ভ্যারিয়েবল", "সাইজ, রঙ বা অন্য কিছুতে আলাদা — প্রতিটির নিজের স্টক ও দাম"],
              ] as const
            ).map(([k, title, desc]) => (
              <label
                key={k}
                className={cn(
                  "flex cursor-pointer gap-3 rounded-lg border p-3 text-sm",
                  type === k && "border-primary bg-primary/5",
                )}
              >
                <input
                  type="radio"
                  name="product-type"
                  value={k}
                  checked={type === k}
                  onChange={() => setValue("type", k, { shouldDirty: true })}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-medium">{title}</span>
                  <span className="text-muted-foreground block">{desc}</span>
                </span>
              </label>
            ))}
            {type === "SIMPLE" && (variantCount?.length ?? 0) > 1 ? (
              <p
                className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950 sm:col-span-2"
                role="alert"
              >
                সেভ করলে প্রথম ভ্যারিয়েন্ট ছাড়া বাকি{" "}
                {(variantCount.length - 1).toLocaleString("bn-BD")}টি মুছে যাবে।
              </p>
            ) : null}
          </CardContent>
        </Card>

        {type === "SIMPLE" ? (
          <SimpleStock form={form} err={err} />
        ) : (
          <VariableEditor form={form} err={err} attributes={attributes} />
        )}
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

const ZOOM_MIN_WIDTH = 1200;

/** ছবির থাম্বনেইল — জুমের জন্য ছোট হলে "ছোট" চিহ্ন */
function SizedThumb({ url }: { url: string }) {
  const [width, setWidth] = useState<number | null>(null);
  const small = width !== null && width < ZOOM_MIN_WIDTH;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt=""
        // ক্যাশ থেকে এলে React জোড়ার আগেই লোড হয়ে যায় — তখন onLoad আসে না
        ref={(el) => {
          if (el?.complete && el.naturalWidth) setWidth(el.naturalWidth);
        }}
        onLoad={(e) => setWidth(e.currentTarget.naturalWidth)}
        className="aspect-square w-full object-cover"
      />
      {small ? (
        <span
          title={`${width}px — জুমের জন্য অন্তত ${ZOOM_MIN_WIDTH}px চওড়া ছবি দিন`}
          className="absolute top-1 right-1 rounded bg-amber-100 px-1.5 text-xs text-amber-950"
        >
          ছোট ছবি
        </span>
      ) : null}
    </>
  );
}
