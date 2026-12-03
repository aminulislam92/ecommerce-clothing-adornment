"use server";

import { updateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { uniqueSlug } from "@/lib/slug";
import { nestedValidationError, type ActionResult } from "@/lib/action-result";
import { productSchema, type ProductInput } from "@/validations/catalog";

const CATALOG_TAG = "catalog";

export async function saveProduct(id: string | null, input: ProductInput): Promise<ActionResult<{ id: string }>> {
  await requirePermission("products:edit");
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return nestedValidationError(parsed.error);
  const d = parsed.data;

  // ক্যাটাগরি/ব্র্যান্ড সত্যিই আছে কিনা
  const [category, brand] = await Promise.all([
    prisma.category.findUnique({ where: { id: d.categoryId }, select: { id: true } }),
    d.brandId ? prisma.brand.findUnique({ where: { id: d.brandId }, select: { id: true } }) : null,
  ]);
  if (!category) return { ok: false, error: "", fieldErrors: { categoryId: ["ক্যাটাগরি পাওয়া যায়নি"] } };
  if (d.brandId && !brand) return { ok: false, error: "", fieldErrors: { brandId: ["ব্র্যান্ড পাওয়া যায়নি"] } };

  // এডিটে শুধু এই পণ্যেরই ভ্যারিয়েন্ট id গ্রহণযোগ্য
  if (id) {
    const own = await prisma.productVariant.findMany({ where: { productId: id }, select: { id: true } });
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
      if (clash.some((c) => c.sku === v.sku.toUpperCase())) fieldErrors[`variants.${i}.sku`] = ["এই SKU অন্য পণ্যে আছে"];
    });
    return { ok: false, error: "কিছু SKU অন্য পণ্যে ব্যবহৃত", fieldErrors };
  }

  const slug = d.slug
    ? d.slug
    : await uniqueSlug(d.name, async (s) => !!(await prisma.product.findFirst({ where: { slug: s, NOT: { id: id ?? "" } } })));
  const slugTaken = await prisma.product.findFirst({ where: { slug, NOT: { id: id ?? "" } }, select: { id: true } });
  if (slugTaken) return { ok: false, error: "", fieldErrors: { slug: ["এই স্লাগ আগেই ব্যবহৃত"] } };

  // স্টোরফ্রন্টের জন্য: সর্বনিম্ন বিক্রয়মূল্য ও মোট স্টক
  const effective = d.salePrice ?? d.basePrice;
  const minPrice = Math.min(...d.variants.map((v) => Number(v.price ?? effective))).toFixed(2);
  const totalStock = d.variants.reduce((sum, v) => sum + v.stock, 0);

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
    minPrice,
    totalStock,
  };
  const images = d.images.map((img, position) => ({ url: img.url, alt: img.alt || null, position }));
  const variantData = (v: (typeof d.variants)[number]) => ({
    size: v.size || null,
    color: v.color || null,
    sku: v.sku.toUpperCase(),
    price: v.price,
    stock: v.stock,
  });

  const productId = await prisma.$transaction(async (tx) => {
    if (!id) {
      const created = await tx.product.create({
        data: {
          ...fields,
          images: { create: images },
          variants: { create: d.variants.map(variantData) },
        },
      });
      return created.id;
    }

    await tx.product.update({ where: { id }, data: fields });
    await tx.productImage.deleteMany({ where: { productId: id } });
    if (images.length) await tx.productImage.createMany({ data: images.map((i) => ({ ...i, productId: id })) });

    // ফর্ম থেকে বাদ পড়া ভ্যারিয়েন্ট মুছুন — পুরোনো অর্ডারে নাম/দাম স্ন্যাপশট থাকায় অর্ডার ঠিক থাকে
    const keepIds = d.variants.flatMap((v) => (v.id ? [v.id] : []));
    await tx.productVariant.deleteMany({ where: { productId: id, id: { notIn: keepIds } } });
    // SKU অদলবদলে unique সংঘর্ষ এড়াতে আগে অস্থায়ী SKU
    for (const v of d.variants.filter((v) => v.id)) {
      await tx.productVariant.update({ where: { id: v.id }, data: { sku: `TMP-${v.id}` } });
    }
    for (const v of d.variants) {
      if (v.id) await tx.productVariant.update({ where: { id: v.id }, data: variantData(v) });
      else await tx.productVariant.create({ data: { ...variantData(v), productId: id } });
    }
    return id;
  });

  updateTag(CATALOG_TAG);
  return { ok: true, message: id ? "পণ্য আপডেট হয়েছে" : "পণ্য যোগ হয়েছে", data: { id: productId } };
}

export async function setProductFlag(
  id: string,
  flag: "isActive" | "isFeatured",
  value: boolean,
): Promise<ActionResult> {
  await requirePermission("products:edit");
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
