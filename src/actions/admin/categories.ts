"use server";

import { updateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { uniqueSlug } from "@/lib/slug";
import { validationError, type ActionResult } from "@/lib/action-result";
import { categorySchema, brandSchema, type CategoryInput, type BrandInput } from "@/validations/catalog";

// স্টোরফ্রন্টের ক্যাশ করা ক্যাটালগ ডাটা এই ট্যাগে — বদলালে সাথে সাথে নতুন ডাটা দেখাবে
const CATALOG_TAG = "catalog";

// ───────── ক্যাটাগরি ─────────

export async function saveCategory(id: string | null, input: CategoryInput): Promise<ActionResult> {
  await requirePermission("products:edit");
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const d = parsed.data;
  const parentId = d.parentId || null;

  if (id && parentId) {
    // নিজেকে বা নিজের সাব-ক্যাটাগরিকে প্যারেন্ট করা যাবে না (চক্র তৈরি হবে)
    let cursor: string | null = parentId;
    while (cursor) {
      if (cursor === id) {
        return { ok: false, error: "", fieldErrors: { parentId: ["নিজের সাব-ক্যাটাগরিকে প্যারেন্ট করা যাবে না"] } };
      }
      const parent: { parentId: string | null } | null = await prisma.category.findUnique({
        where: { id: cursor },
        select: { parentId: true },
      });
      cursor = parent?.parentId ?? null;
    }
  }

  const slug = d.slug
    ? d.slug
    : await uniqueSlug(d.name, async (s) => !!(await prisma.category.findFirst({ where: { slug: s, NOT: { id: id ?? "" } } })));
  const taken = await prisma.category.findFirst({ where: { slug, NOT: { id: id ?? "" } }, select: { id: true } });
  if (taken) return { ok: false, error: "", fieldErrors: { slug: ["এই স্লাগ আগেই ব্যবহৃত"] } };

  const data = {
    name: d.name,
    nameBn: d.nameBn || null,
    slug,
    parentId,
    image: d.image || null,
    sortOrder: d.sortOrder,
    isActive: d.isActive,
  };
  if (id) await prisma.category.update({ where: { id }, data });
  else await prisma.category.create({ data });

  updateTag(CATALOG_TAG);
  return { ok: true, message: id ? "ক্যাটাগরি আপডেট হয়েছে" : "ক্যাটাগরি যোগ হয়েছে" };
}

export async function deleteCategory(id: string): Promise<ActionResult> {
  await requirePermission("products:edit");
  const counts = await prisma.category.findUnique({
    where: { id },
    select: { _count: { select: { products: true, children: true } } },
  });
  if (!counts) return { ok: false, error: "ক্যাটাগরি পাওয়া যায়নি" };
  if (counts._count.children > 0) return { ok: false, error: "আগে এর সাব-ক্যাটাগরিগুলো সরান বা মুছুন" };
  if (counts._count.products > 0) {
    return { ok: false, error: `এই ক্যাটাগরিতে ${counts._count.products}টি পণ্য আছে — আগে পণ্যগুলো অন্য ক্যাটাগরিতে সরান` };
  }
  await prisma.category.delete({ where: { id } });
  updateTag(CATALOG_TAG);
  return { ok: true, message: "ক্যাটাগরি মুছে ফেলা হয়েছে" };
}

// ───────── ব্র্যান্ড ─────────

export async function saveBrand(id: string | null, input: BrandInput): Promise<ActionResult> {
  await requirePermission("products:edit");
  const parsed = brandSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const d = parsed.data;

  const slug = d.slug
    ? d.slug
    : await uniqueSlug(d.name, async (s) => !!(await prisma.brand.findFirst({ where: { slug: s, NOT: { id: id ?? "" } } })));
  const taken = await prisma.brand.findFirst({ where: { slug, NOT: { id: id ?? "" } }, select: { id: true } });
  if (taken) return { ok: false, error: "", fieldErrors: { slug: ["এই স্লাগ আগেই ব্যবহৃত"] } };

  const data = { name: d.name, slug, logo: d.logo || null };
  if (id) await prisma.brand.update({ where: { id }, data });
  else await prisma.brand.create({ data });

  updateTag(CATALOG_TAG);
  return { ok: true, message: id ? "ব্র্যান্ড আপডেট হয়েছে" : "ব্র্যান্ড যোগ হয়েছে" };
}

export async function deleteBrand(id: string): Promise<ActionResult> {
  await requirePermission("products:edit");
  const products = await prisma.product.count({ where: { brandId: id } });
  if (products > 0) return { ok: false, error: `এই ব্র্যান্ডের ${products}টি পণ্য আছে — আগে পণ্যগুলো থেকে ব্র্যান্ড সরান` };
  await prisma.brand.delete({ where: { id } }).catch(() => null);
  updateTag(CATALOG_TAG);
  return { ok: true, message: "ব্র্যান্ড মুছে ফেলা হয়েছে" };
}
