import type { Metadata } from "next";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { AttributeManager } from "@/components/admin/attribute-manager";

export const metadata: Metadata = { title: "অ্যাট্রিবিউট" };

export default function AttributesPage() {
  return (
    <>
      <PageHeader
        title="অ্যাট্রিবিউট"
        description="সাইজ, কালার, কাপড়, ওজন — যেগুলো দিয়ে একই পণ্যের আলাদা ভ্যারিয়েন্ট হয়। এখানে বানালে সব পণ্যে ব্যবহার করা যায়।"
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  await requirePermission("products:edit");
  const attrs = await prisma.attribute.findMany({
    orderBy: [{ position: "asc" }, { name: "asc" }],
    include: {
      values: {
        orderBy: [{ position: "asc" }, { value: "asc" }],
        include: { _count: { select: { options: true } } },
      },
      _count: { select: { products: true } },
    },
  });
  return (
    <AttributeManager
      attributes={attrs.map((a) => ({
        id: a.id,
        name: a.name,
        slug: a.slug,
        kind: a.kind,
        products: a._count.products,
        values: a.values.map((v) => ({
          id: v.id,
          value: v.value,
          hex: v.hex,
          image: v.image,
          used: v._count.options,
        })),
      }))}
    />
  );
}
