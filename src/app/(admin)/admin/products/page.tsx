import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Pencil, Plus } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { DEFAULT_LOW_STOCK, isLowStock } from "@/lib/stock";

/** যেসব পণ্যের কোনো চালু ভ্যারিয়েন্ট তার সীমার নিচে */
async function lowStockProductIds() {
  const rows = await prisma.$queryRaw<{ productId: string }[]>`
    SELECT DISTINCT "productId" FROM "ProductVariant"
    WHERE "isActive" AND "stock" <= COALESCE("lowStockAt", ${DEFAULT_LOW_STOCK})`;
  return rows.map((r) => r.productId);
}
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { formatBDT } from "@/lib/format";
import { getPage, getParam, paginate, PAGE_SIZE } from "@/lib/admin-query";
import { getCatalogOptions } from "@/lib/catalog-options";
import { deleteProduct } from "@/actions/admin/products";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/admin/page-header";
import { SearchForm } from "@/components/admin/search-form";
import { NativeSelect } from "@/components/admin/native-select";
import { Pager } from "@/components/admin/pager";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { ProductFlagSwitch } from "@/components/admin/product-flag-switch";

export const metadata: Metadata = { title: "পণ্য" };

export default function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Products searchParams={searchParams} />
    </Suspense>
  );
}

async function Products({
  searchParams,
}: {
  searchParams: PageProps<"/admin/products">["searchParams"];
}) {
  const user = await requirePermission("products:view");
  const canEdit = can(user.role, "products:edit");
  const sp = await searchParams;
  const q = getParam(sp, "q");
  const category = getParam(sp, "category");
  const status = getParam(sp, "status");
  const page = getPage(sp);

  const where: Prisma.ProductWhereInput = {
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { nameBn: { contains: q } },
            { slug: { contains: q.toLowerCase() } },
            { variants: { some: { sku: { contains: q.toUpperCase() } } } },
          ],
        }
      : {}),
    ...(category ? { categoryId: category } : {}),
    ...(status === "active" ? { isActive: true } : {}),
    ...(status === "inactive" ? { isActive: false } : {}),
    ...(status === "featured" ? { isFeatured: true } : {}),
    ...(status === "low" ? { id: { in: await lowStockProductIds() } } : {}),
  };

  const [total, products, options] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      ...paginate(page),
      include: {
        category: { select: { name: true } },
        images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
        variants: { select: { stock: true, lowStockAt: true, isActive: true } },
      },
    }),
    getCatalogOptions(),
  ]);

  return (
    <>
      <PageHeader
        title="পণ্য"
        description="সব পণ্য, দাম ও স্টক"
        actions={
          canEdit ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link href="/admin/products/stock" />}
              >
                কেনা দাম ও স্টক
              </Button>
              <Button nativeButton={false} render={<Link href="/admin/products/new" />}>
                <Plus /> নতুন পণ্য
              </Button>
            </div>
          ) : null
        }
      />

      <SearchForm placeholder="নাম বা SKU..." defaultValue={q}>
        <NativeSelect
          name="category"
          defaultValue={category}
          className="w-44"
          aria-label="ক্যাটাগরি"
        >
          <option value="">সব ক্যাটাগরি</option>
          {options.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="status" defaultValue={status} className="w-40" aria-label="অবস্থা">
          <option value="">সব অবস্থা</option>
          <option value="active">চালু</option>
          <option value="inactive">লুকানো</option>
          <option value="featured">ফিচার্ড</option>
          <option value="low">কম স্টক</option>
        </NativeSelect>
      </SearchForm>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">ছবি</TableHead>
              <TableHead>নাম</TableHead>
              <TableHead className="hidden md:table-cell">ক্যাটাগরি</TableHead>
              <TableHead className="text-right">দাম</TableHead>
              <TableHead className="text-right">স্টক</TableHead>
              <TableHead>চালু</TableHead>
              <TableHead className="hidden md:table-cell">ফিচার্ড</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-muted-foreground py-10 text-center">
                  {q || category || status ? "কোনো পণ্য মেলেনি" : "এখনো কোনো পণ্য নেই"}
                </TableCell>
              </TableRow>
            ) : (
              products.map((p) => {
                const live = p.variants.filter((v) => v.isActive);
                const stock = live.reduce((s, v) => s + v.stock, 0);
                const low = live.some(isLowStock);
                return (
                  <TableRow key={p.id}>
                    <TableCell>
                      {p.images[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.images[0].url}
                          alt=""
                          className="size-12 rounded border object-cover"
                        />
                      ) : (
                        <div className="bg-muted size-12 rounded border" />
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{p.name}</div>
                      {p.nameBn ? (
                        <div className="text-muted-foreground text-xs">{p.nameBn}</div>
                      ) : null}
                      <div className="text-muted-foreground text-xs">
                        {p.type === "SIMPLE" ? "সিম্পল" : `${p.variants.length}টি ভ্যারিয়েন্ট`}
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{p.category.name}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {p.salePrice ? (
                        <>
                          <div className="font-medium">{formatBDT(p.salePrice)}</div>
                          <div className="text-muted-foreground text-xs line-through">
                            {formatBDT(p.basePrice)}
                          </div>
                        </>
                      ) : (
                        formatBDT(p.basePrice)
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {low ? <Badge variant="destructive">{stock}</Badge> : stock}
                    </TableCell>
                    <TableCell>
                      {canEdit ? (
                        <ProductFlagSwitch
                          id={p.id}
                          flag="isActive"
                          value={p.isActive}
                          label="স্টোরে চালু"
                        />
                      ) : p.isActive ? (
                        "হ্যাঁ"
                      ) : (
                        "না"
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {canEdit ? (
                        <ProductFlagSwitch
                          id={p.id}
                          flag="isFeatured"
                          value={p.isFeatured}
                          label="ফিচার্ড"
                        />
                      ) : p.isFeatured ? (
                        "হ্যাঁ"
                      ) : (
                        "না"
                      )}
                    </TableCell>
                    <TableCell>
                      {canEdit ? (
                        <div className="flex justify-end">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="এডিট"
                            nativeButton={false}
                            render={<Link href={`/admin/products/${p.id}`} />}
                          >
                            <Pencil />
                          </Button>
                          <ConfirmDelete
                            title={`"${p.name}" মুছবেন?`}
                            description="অর্ডার থাকলে পণ্যটি মুছে না দিয়ে নিষ্ক্রিয় করা হবে।"
                            action={deleteProduct.bind(null, p.id)}
                          />
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      <Pager
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        searchParams={Object.fromEntries(
          Object.entries({ q, category, status }).filter(([, v]) => v),
        )}
      />
    </>
  );
}
