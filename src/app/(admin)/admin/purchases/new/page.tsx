import type { Metadata } from "next";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";
import { PurchaseForm } from "@/components/admin/purchase-forms";

export const metadata: Metadata = { title: "নতুন ক্রয়" };

export default function NewPurchasePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <>
      <PageHeader title="নতুন ক্রয়" />
      <Suspense fallback={<Skeleton className="h-[500px] w-full" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Form({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission("purchases:manage");
  const sp = await searchParams;
  const suppliers = await prisma.supplier.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  const pre =
    typeof sp.supplier === "string" && suppliers.some((s) => s.id === sp.supplier)
      ? sp.supplier
      : "";
  return (
    <PurchaseForm
      suppliers={suppliers}
      initial={{
        supplierId: pre,
        expectedAt: "",
        extraCost: "",
        discount: "",
        note: "",
        lines: [],
      }}
    />
  );
}
