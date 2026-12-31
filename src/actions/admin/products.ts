"use server";

import { revalidateTag, updateTag } from "next/cache";
import { after } from "next/server";
import { embedProduct } from "@/lib/image-search";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { uniqueSlug } from "@/lib/slug";
import { unitPrice } from "@/lib/pricing";
import { logMovement } from "@/lib/order-stock";
import { nestedValidationError, type ActionResult } from "@/lib/action-result";
import { productSchema, type ProductInput } from "@/validations/catalog";

const CATALOG_TAG = "catalog";

export async function saveProduct(
  id: string | null,
  input: ProductInput,
): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("products:edit");
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return nestedValidationError(parsed.error);
  const d = parsed.data;

  // ক্যাটাগরি/ব্র্যান্ড সত্যিই আছে কিনা
  const [category, brand] = await Promise.all([
    prisma.category.findUnique({ where: { id: d.categoryId }, select: { id: true } }),
    d.brandId ? prisma.brand.findUnique({ where: { id: d.brandId }, select: { id: true } }) : null,
  ]);
  if (!category)
    return { ok: false, error: "", fieldErrors: { categoryId: ["ক্যাটাগরি পাওয়া যায়নি"] } };
  if (d.brandId && !brand)
    return { ok: false, error: "", fieldErrors: { brandId: ["ব্র্যান্ড পাওয়া যায়নি"] } };

  // এডিটে শুধু এই পণ্যেরই ভ্যারিয়েন্ট id গ্রহণযোগ্য
  if (id) {
    const own = await prisma.productVariant.findMany({
      where: { productId: id },
      select: { id: true },
    });
    const ownIds = new Set(own.map((v) => v.id));
    if (d.variants.some((v) => v.id && !ownIds.has(v.id))) {
      return { ok: false, error: "ভ্যারিয়েন্টের তথ্য মিলছে না — পেজ রিফ্রেশ করে আবার চেষ্টা করুন" };
    }
  }

  // SKU অন্য পণ্যে ব্যবহৃত কিনা
  const skus = d.variants.map((v) => v.sku.toUpperCase());
  const clash = await prisma.productVariant.findMany({
    where: { sku: { in: skus }, ...(id ? { NOT: { productId: id } } : {}) },
    select: { sku: true },
  });
  if (clash.length) {
    const fieldErrors: Record<string, string[]> = {};
    d.variants.forEach((v, i) => {
      if (clash.some((c) => c.sku === v.sku.toUpperCase()))
        fieldErrors[`variants.${i}.sku`] = ["এই SKU অন্য পণ্যে আছে"];
    });
    return { ok: false, error: "কিছু SKU অন্য পণ্যে ব্যবহৃত", fieldErrors };
  }

  const slug = d.slug
    ? d.slug
    : await uniqueSlug(
        d.name,
        async (s) =>
          !!(await prisma.product.findFirst({ where: { slug: s, NOT: { id: id ?? "" } } })),
      );
  const slugTaken = await prisma.product.findFirst({
    where: { slug, NOT: { id: id ?? "" } },
    select: { id: true },
  });
  if (slugTaken) return { ok: false, error: "", fieldErrors: { slug: ["এই স্লাগ আগেই ব্যবহৃত"] } };

  // অ্যাট্রিবিউট ও মান সত্যিই আছে কিনা, আর মান সেই অ্যাট্রিবিউটেরই কিনা
  const attrs = d.type === "SIMPLE" ? [] : d.attributes;
  const attrRows = attrs.length
    ? await prisma.attribute.findMany({
        where: { id: { in: attrs.map((a) => a.attributeId) } },
        select: {
          id: true,
          slug: true,
          values: { select: { id: true, value: true } },
        },
      })
    : [];
  const attrById = new Map(attrRows.map((a) => [a.id, a]));
  for (const [i, a] of attrs.entries()) {
    const row = attrById.get(a.attributeId);
    const known = new Set(row?.values.map((v) => v.id));
    if (!row || a.valueIds.some((v) => !known.has(v))) {
      return {
        ok: false,
        error: "অ্যাট্রিবিউটের তথ্য মিলছে না — পেজ রিফ্রেশ করে আবার চেষ্টা করুন",
        fieldErrors: { [`attributes.${i}.attributeId`]: ["পাওয়া যায়নি"] },
      };
    }
  }
  const valueText = new Map(attrRows.flatMap((a) => a.values.map((v) => [v.id, v.value] as const)));

  // ভ্যারিয়েন্টের ছবি শুধু এই পণ্যের ছবিগুলোর একটি
  const imageUrls = new Set(d.images.map((i) => i.url));
  const variants = d.variants.map((v, position) => {
    const options = attrs.map((a) => ({
      attributeId: a.attributeId,
      valueId: v.options[a.attributeId]!,
      slug: attrById.get(a.attributeId)!.slug,
      text: valueText.get(v.options[a.attributeId]!)!,
    }));
    const pick = (slug: string) => options.find((o) => o.slug === slug)?.text ?? null;
    const label =
      options.map((o) => (o.slug === "size" ? `সাইজ ${o.text}` : o.text)).join(", ") || null;
    return {
      id: v.id,
      options,
      data: {
        size: pick("size"),
        color: pick("color"),
        label,
        sku: v.sku.toUpperCase(),
        price: v.price,
        salePrice: v.salePrice,
        costPrice: v.costPrice,
        barcode: v.barcode || null,
        stock: v.stock,
        lowStockAt: v.lowStockAt,
        weight: v.weight,
        image: v.image && imageUrls.has(v.image) ? v.image : null,
        isActive: d.type === "SIMPLE" ? true : v.isActive,
        position,
      },
    };
  });

  // স্টোরফ্রন্টের জন্য: চালু ভ্যারিয়েন্টের দামের রেঞ্জ ও মোট স্টক
  const live = variants.filter((v) => v.data.isActive);
  if (live.length === 0)
    return { ok: false, error: "", fieldErrors: { variants: ["অন্তত একটি ভ্যারিয়েন্ট চালু রাখুন"] } };
  const prices = live.map((v) => unitPrice(v.data, d));
  const minPrice = Math.min(...prices).toFixed(2);
  const maxPrice = Math.max(...prices).toFixed(2);
  const totalStock = live.reduce((sum, v) => sum + v.data.stock, 0);

  const fields = {
    name: d.name,
    nameBn: d.nameBn || null,
    slug,
    description: d.description || null,
    specs: d.specs,
    basePrice: d.basePrice,
    salePrice: d.salePrice,
    categoryId: d.categoryId,
    brandId: d.brandId || null,
    isActive: d.isActive,
    isFeatured: d.isFeatured,
    type: d.type,
    minPrice,
    maxPrice,
    totalStock,
  };
  const images = d.images.map((img, position) => ({
    url: img.url,
    alt: img.alt || null,
    position,
  }));

  const productId = await prisma.$transaction(async (tx) => {
    let pid = id;
    if (!pid) {
      const created = await tx.product.create({
        data: { ...fields, images: { create: images } },
      });
      pid = created.id;
    } else {
      await tx.product.update({ where: { id: pid }, data: fields });
      await tx.productImage.deleteMany({ where: { productId: pid } });
      if (images.length)
        await tx.productImage.createMany({ data: images.map((i) => ({ ...i, productId: pid! })) });
      // ফর্ম থেকে বাদ পড়া ভ্যারিয়েন্ট মুছুন — পুরোনো অর্ডারে নাম/দাম স্ন্যাপশট থাকায় অর্ডার ঠিক থাকে
      const keepIds = variants.flatMap((v) => (v.id ? [v.id] : []));
      await tx.productVariant.deleteMany({ where: { productId: pid, id: { notIn: keepIds } } });
      // SKU অদলবদলে unique সংঘর্ষ এড়াতে আগে অস্থায়ী SKU
      for (const v of variants.filter((v) => v.id)) {
        await tx.productVariant.update({ where: { id: v.id }, data: { sku: `TMP-${v.id}` } });
      }
    }

    await tx.productAttribute.deleteMany({ where: { productId: pid } });
    if (attrs.length)
      await tx.productAttribute.createMany({
        data: attrs.map((a, position) => ({
          productId: pid!,
          attributeId: a.attributeId,
          position,
        })),
      });

    const options: { variantId: string; attributeId: string; valueId: string }[] = [];
    for (const v of variants) {
      const prev = v.id
        ? await tx.productVariant.findUnique({ where: { id: v.id }, select: { stock: true } })
        : null;
      const sel = { id: true, productId: true, sku: true, label: true, stock: true } as const;
      const saved = v.id
        ? await tx.productVariant.update({ where: { id: v.id }, data: v.data, select: sel })
        : await tx.productVariant.create({ data: { ...v.data, productId: pid }, select: sel });
      // স্টকের খাতা — ফর্মে হাতে বদলানো বা নতুন ভ্যারিয়েন্টের শুরুর স্টক
      await logMovement(tx, saved, saved.stock - (prev?.stock ?? 0), {
        reason: prev ? "PRODUCT_EDIT" : "INITIAL",
        userId: user.id,
      });
      for (const o of v.options)
        options.push({ variantId: saved.id, attributeId: o.attributeId, valueId: o.valueId });
    }
    await tx.variantOption.deleteMany({ where: { variant: { productId: pid } } });
    if (options.length) await tx.variantOption.createMany({ data: options });
    return pid;
  });

  updateTag(CATALOG_TAG);
  // ছবি দিয়ে খোঁজার ছাপ — উত্তর পাঠানোর পরে (সার্ভারে না চললে অ্যাডমিনের "ছাপ তৈরি করুন" দিয়ে)
  after(async () => {
    const r = await embedProduct(productId).catch(() => "fail");
    if (r === "done") revalidateTag(CATALOG_TAG, { expire: 0 });
  });
  return { ok: true, message: id ? "পণ্য আপডেট হয়েছে" : "পণ্য যোগ হয়েছে", data: { id: productId } };
}

export async function setProductFlag(
  id: string,
  flag: "isActive" | "isFeatured",
  value: boolean,
): Promise<ActionResult> {
  await requirePermission("products:edit");
  // ক্লায়েন্ট থেকে যা খুশি পাঠানো যায় — শুধু এই দুটো ঘর, আর মান সত্য/মিথ্যা
  if (typeof id !== "string" || (flag !== "isActive" && flag !== "isFeatured"))
    return { ok: false, error: "ভুল অনুরোধ" };
  if (typeof value !== "boolean") return { ok: false, error: "ভুল অনুরোধ" };
  await prisma.product.update({ where: { id }, data: { [flag]: value } });
  updateTag(CATALOG_TAG);
  return { ok: true };
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  await requirePermission("products:edit");
  const ordered = await prisma.orderItem.count({ where: { variant: { productId: id } } });
  if (ordered > 0) {
    // অর্ডারের ইতিহাস রক্ষা করতে মুছে না দিয়ে লুকানো হয়
    await prisma.product.update({ where: { id }, data: { isActive: false } });
    updateTag(CATALOG_TAG);
    return { ok: true, message: "এই পণ্যের অর্ডার আছে, তাই মুছে না দিয়ে নিষ্ক্রিয় করা হয়েছে" };
  }
  await prisma.product.delete({ where: { id } }).catch(() => null);
  updateTag(CATALOG_TAG);
  return { ok: true, message: "পণ্য মুছে ফেলা হয়েছে" };
}
