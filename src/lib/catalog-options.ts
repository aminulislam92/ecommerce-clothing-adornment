import { prisma } from "@/lib/prisma";

// ফর্ম ও ফিল্টারের জন্য ক্যাটাগরি (গাছের ক্রমে, "— " দিয়ে গভীরতা) ও ব্র্যান্ডের তালিকা
export async function getCatalogOptions() {
  const [cats, brands] = await Promise.all([
    prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, parentId: true },
    }),
    prisma.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const byParent = new Map<string | null, typeof cats>();
  for (const c of cats) byParent.set(c.parentId, [...(byParent.get(c.parentId) ?? []), c]);
  const categories: { id: string; label: string }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const c of byParent.get(parentId) ?? []) {
      categories.push({ id: c.id, label: `${"— ".repeat(depth)}${c.name}` });
      walk(c.id, depth + 1);
    }
  };
  walk(null, 0);

  return { categories, brands: brands.map((b) => ({ id: b.id, label: b.name })) };
}

export type AttributeOption = {
  id: string;
  name: string;
  slug: string;
  kind: "TEXT" | "COLOR" | "IMAGE";
  values: { id: string; value: string; hex: string | null; image: string | null }[];
};

/** পণ্যের ফর্মের জন্য সব অ্যাট্রিবিউট ও তাদের মান */
export async function getAttributeOptions(): Promise<AttributeOption[]> {
  return prisma.attribute.findMany({
    orderBy: [{ position: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      kind: true,
      values: {
        orderBy: [{ position: "asc" }, { value: "asc" }],
        select: { id: true, value: true, hex: true, image: true },
      },
    },
  });
}
