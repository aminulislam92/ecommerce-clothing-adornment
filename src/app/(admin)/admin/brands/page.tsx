import type { Metadata } from "next";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { deleteBrand } from "@/actions/admin/categories";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/admin/page-header";
import { BrandDialog } from "@/components/admin/brand-dialog";
import { ConfirmDelete } from "@/components/admin/confirm-delete";

export const metadata: Metadata = { title: "ব্র্যান্ড" };

export default function BrandsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Brands />
    </Suspense>
  );
}

async function Brands() {
  await requirePermission("products:edit");
  const brands = await prisma.brand.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { products: true } } },
  });

  return (
    <>
      <PageHeader title="ব্র্যান্ড" description="পণ্যের ব্র্যান্ড বা প্রস্তুতকারক" actions={<BrandDialog />} />
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">লোগো</TableHead>
              <TableHead>নাম</TableHead>
              <TableHead>স্লাগ</TableHead>
              <TableHead className="text-right">পণ্য</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {brands.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                  এখনো কোনো ব্র্যান্ড নেই
                </TableCell>
              </TableRow>
            ) : (
              brands.map((b) => (
                <TableRow key={b.id}>
                  <TableCell>
                    {b.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={b.logo} alt="" className="size-10 rounded border object-contain" />
                    ) : (
                      <div className="size-10 rounded border bg-muted" />
                    )}
                  </TableCell>
                  <TableCell className="font-medium">{b.name}</TableCell>
                  <TableCell className="font-mono text-xs">{b.slug}</TableCell>
                  <TableCell className="text-right">{b._count.products}</TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      <BrandDialog brand={{ id: b.id, name: b.name, slug: b.slug, logo: b.logo }} />
                      <ConfirmDelete title={`"${b.name}" মুছবেন?`} action={deleteBrand.bind(null, b.id)} />
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
